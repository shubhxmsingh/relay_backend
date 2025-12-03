// Task controller: handles CRUD, listing, bulk upload and Google sync flows
const {
  Task: STask,
  User: SUser,
  Group: SGroup,
  Department: SDepartment,
  Notification: SNotification,
  Project: SProject,
  ProjectMember,
  TaskAction: STaskAction,
  TaskActionAttachment: STaskActionAttachment,
  TaskDelegation: STaskDelegation,
  Role: SRole,
  Permission: SPermission,
} = require("../models");
const sequelize = require("../config/sequelize");
const { decodeToken } = require("../utils/jwt");
const GoogleService = require("../services/googleService");
const { sendOTPEmail, sendTaskAssignmentEmail } = require("../utils/email");
const XLSX = require("xlsx");
const { Op, fn, col, where } = require("sequelize");
const { aggregateScopes } = require("../utils/roleScope");
const fs = require("fs");
const path = require("path");
const UPLOADS_DIR = path.join(__dirname, "..", "uploads");

const normalizeEmailValue = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : null;

const splitAssignedValues = (value) => {
  if (Array.isArray(value)) {
    return value.flatMap((item) => splitAssignedValues(item)).filter(Boolean);
  }

  if (value === null || value === undefined) {
    return [];
  }

  if (typeof value !== "string") {
    const str = String(value).trim();
    return str ? [str] : [];
  }

  return value
    .split(/[,;\n]+/)
    .map((segment) => segment.trim())
    .filter(Boolean);
};

const normalizeHeaderKey = (header) => {
  if (header === null || header === undefined) {
    return "";
  }

  return String(header)
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z0-9@]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_");
};

const normalizeDateInput = (value) => {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const toIsoDate = (yyyy, mm, dd) => {
    const yearNum = parseInt(yyyy, 10);
    const monthNum = parseInt(mm, 10);
    const dayNum = parseInt(dd, 10);

    if (!Number.isFinite(yearNum) || yearNum <= 0) {
      return null;
    }
    if (!Number.isFinite(monthNum) || monthNum < 1 || monthNum > 12) {
      return null;
    }
    if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > 31) {
      return null;
    }

    const candidate = new Date(Date.UTC(yearNum, monthNum - 1, dayNum));
    if (
      candidate.getUTCFullYear() !== yearNum ||
      candidate.getUTCMonth() !== monthNum - 1 ||
      candidate.getUTCDate() !== dayNum
    ) {
      return null;
    }

    return `${String(yearNum).padStart(4, "0")}-${String(monthNum).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
  };

  if (typeof value === "number") {
    const millis = (value - 25569) * 86400 * 1000;
    const excelDate = new Date(millis);
    if (isNaN(excelDate.getTime())) {
      return null;
    }
    return excelDate.toISOString().slice(0, 10);
  }

  if (value instanceof Date) {
    if (isNaN(value.getTime())) {
      return null;
    }
    return value.toISOString().slice(0, 10);
  }

  let str = String(value).trim();
  if (!str) {
    return null;
  }

  str = str.replace(/\u00A0/g, " ");
  let dateOnly = str
    .replace(/T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/i, "")
    .replace(/\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?$/i, "")
    .replace(/\s+\d{1,2}\s*(?:AM|PM)$/i, "")
    .replace(/\s+(GMT|UTC).*/i, "")
    .replace(/\s*\(.*\)$/, "")
    .trim();

  if (!dateOnly) {
    return null;
  }

  const isoMatch = dateOnly.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const [, yyyy, mm, dd] = isoMatch;
    return toIsoDate(yyyy, mm, dd);
  }

  const monthMap = {
    jan: "01",
    january: "01",
    feb: "02",
    february: "02",
    mar: "03",
    march: "03",
    apr: "04",
    april: "04",
    may: "05",
    jun: "06",
    june: "06",
    jul: "07",
    july: "07",
    aug: "08",
    august: "08",
    sep: "09",
    sept: "09",
    september: "09",
    oct: "10",
    october: "10",
    nov: "11",
    november: "11",
    dec: "12",
    december: "12",
  };

  const stripOrdinals = (input) =>
    input.replace(/(\d)(st|nd|rd|th)\b/gi, "$1");

  const ensureYear = (yy) => {
    const trimmed = String(yy).trim();
    if (!trimmed) {
      return null;
    }
    if (/^\d{4}$/.test(trimmed)) {
      return trimmed;
    }
    if (/^\d{3}$/.test(trimmed)) {
      return String(parseInt(trimmed, 10)).padStart(4, "0");
    }
    if (/^\d{1,2}$/.test(trimmed)) {
      const numericYear = parseInt(trimmed, 10);
      if (!Number.isFinite(numericYear)) {
        return null;
      }
      if (numericYear >= 50) {
        return `19${trimmed.padStart(2, "0")}`;
      }
      return `20${trimmed.padStart(2, "0")}`;
    }
    return null;
  };

  const parseMatchedDate = (matchObj) => {
    const groups = matchObj.groups || {};
    let { year, month, day } = groups;
    if (!year || !day) {
      return null;
    }
    year = ensureYear(year);
    if (!year) {
      return null;
    }
    if (month && isNaN(Number(month))) {
      const mKey = month.toLowerCase();
      month = monthMap[mKey];
    }
    if (!month) {
      return null;
    }
    return toIsoDate(year, month, day);
  };

  let textNormalized = stripOrdinals(dateOnly)
    .replace(/,/g, " ")
    .replace(/[-/.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (textNormalized) {
    const dayNames = new Set([
      "mon",
      "monday",
      "tue",
      "tues",
      "tuesday",
      "wed",
      "weds",
      "wednesday",
      "thu",
      "thur",
      "thurs",
      "thursday",
      "fri",
      "friday",
      "sat",
      "saturday",
      "sun",
      "sunday",
    ]);
    const tokens = textNormalized.split(" ");
    if (tokens.length > 1 && dayNames.has(tokens[0].toLowerCase())) {
      textNormalized = tokens.slice(1).join(" ");
    }
  }

  if (textNormalized) {
    const dayMonthYear = textNormalized.match(
      /^(?<day>[0-3]?\d)\s*(?<month>[A-Za-z]+)\s*(?<year>\d{2,4})$/
    );
    if (dayMonthYear) {
      const iso = parseMatchedDate(dayMonthYear);
      if (iso) {
        return iso;
      }
    }

    const monthDayYear = textNormalized.match(
      /^(?<month>[A-Za-z]+)\s*(?<day>[0-3]?\d)\s*(?<year>\d{2,4})$/
    );
    if (monthDayYear) {
      const iso = parseMatchedDate(monthDayYear);
      if (iso) {
        return iso;
      }
    }

    const yearMonthDay = textNormalized.match(
      /^(?<year>\d{4})\s*(?<month>[A-Za-z]+)\s*(?<day>[0-3]?\d)$/
    );
    if (yearMonthDay) {
      const iso = parseMatchedDate(yearMonthDay);
      if (iso) {
        return iso;
      }
    }
  }

  const dayFirstMatch = dateOnly.match(
    /^([0-3]?\d)[-/.]([0-1]?\d)[-/.](\d{2,4})$/
  );
  if (dayFirstMatch) {
    let [, dd, mm, yy] = dayFirstMatch;
    const year = ensureYear(yy);
    if (year) {
      const iso = toIsoDate(year, mm, dd);
      if (iso) {
        return iso;
      }
    }
  }

  const monthFirstMatch = dateOnly.match(
    /^(\d{1,2})[-/.]([0-3]?\d)[-/.](\d{2,4})$/
  );
  if (monthFirstMatch) {
    let [, mm, dd, yy] = monthFirstMatch;
    const year = ensureYear(yy);
    if (year) {
      const iso = toIsoDate(year, mm, dd);
      if (iso) {
        return iso;
      }
    }
  }

  const spacedParts = textNormalized ? textNormalized.split(" ") : [];
  if (spacedParts.length === 3) {
    const [part1, part2, part3] = spacedParts;
    if (/^\d{4}$/.test(part1) && /^\d{1,2}$/.test(part2) && /^\d{1,2}$/.test(part3)) {
      const iso = toIsoDate(part1, part2, part3);
      if (iso) {
        return iso;
      }
    }

    if (/^\d{1,2}$/.test(part1) && /^\d{1,2}$/.test(part2) && /^\d{2,4}$/.test(part3)) {
      const yearCandidate = ensureYear(part3);
      if (yearCandidate) {
        const isoDayFirst = toIsoDate(yearCandidate, part2, part1);
        if (isoDayFirst) {
          return isoDayFirst;
        }
        const isoMonthFirst = toIsoDate(yearCandidate, part1, part2);
        if (isoMonthFirst) {
          return isoMonthFirst;
        }
      }
    }
  }

  const compactYearFirst = dateOnly.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compactYearFirst) {
    const [, yyyy, mm, dd] = compactYearFirst;
    const iso = toIsoDate(yyyy, mm, dd);
    if (iso) {
      return iso;
    }
  }

  const digitsOnly = dateOnly.replace(/\D/g, "");
  if (digitsOnly.length >= 6) {
    const normalizedDigits = digitsOnly.length === 7 ? `0${digitsOnly}` : digitsOnly;
    if (normalizedDigits.length === 8) {
      const yearPart = normalizedDigits.slice(-4);
      const monthFirst = normalizedDigits.slice(0, 2);
      const dayFromMonthFirst = normalizedDigits.slice(2, 4);
      const isoMonthFirst = toIsoDate(yearPart, monthFirst, dayFromMonthFirst);
      if (isoMonthFirst) {
        return isoMonthFirst;
      }

      const dayFirst = normalizedDigits.slice(0, 2);
      const monthFromDayFirst = normalizedDigits.slice(2, 4);
      const isoDayFirst = toIsoDate(yearPart, monthFromDayFirst, dayFirst);
      if (isoDayFirst) {
        return isoDayFirst;
      }
    }
  }

  const compactDayFirst = dateOnly.match(/^([0-3]?\d)([0-1]?\d)(\d{2,4})$/);
  if (compactDayFirst) {
    let [, dd, mm, yy] = compactDayFirst;
    const year = ensureYear(yy);
    if (year) {
      const isoDayFirst = toIsoDate(year, mm, dd);
      if (isoDayFirst) {
        return isoDayFirst;
      }
      const isoMonthFirst = toIsoDate(year, dd, mm);
      if (isoMonthFirst) {
        return isoMonthFirst;
      }
    }
  }

  const parsed = new Date(dateOnly);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }

  return null;
};

const formatISOToDDMMYYYY = (iso) => {
  if (!iso || typeof iso !== "string") {
    return null;
  }
  const parts = iso.split("-");
  if (parts.length !== 3) {
    return null;
  }
  const [yyyy, mm, dd] = parts;
  return `${dd.padStart(2, "0")}-${mm.padStart(2, "0")}-${yyyy}`;
};

const normalizeToSqlDate = (value) => {
  if (value === null || value === undefined) {
    return null;
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return null;
    }
    return value.toISOString().slice(0, 10);
  }

  const raw = String(value).trim();
  if (!raw) {
    return null;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw;
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString().slice(0, 10);
};

const formatDateForDisplay = (value) => {
  const normalized = normalizeToSqlDate(value);
  if (!normalized) {
    return null;
  }
  const date = new Date(`${normalized}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toLocaleDateString();
};

const toSqlDateOnly = (value) => {
  const normalized = normalizeToSqlDate(value);
  return normalized || null;
};

const toSqlDateTime = (value) => {
  if (value === null || value === undefined) {
    return null;
  }

  const dateValue =
    value instanceof Date
      ? value
      : typeof value === "number"
      ? new Date(value)
      : new Date(String(value).trim());

  if (Number.isNaN(dateValue.getTime())) {
    return null;
  }

  const isoWithoutZ = dateValue.toISOString().slice(0, 23);
  return isoWithoutZ.replace("T", " ");
};

const toSqlDateTimeLiteral = (value) => {
  const formatted = toSqlDateTime(value);
  if (!formatted) {
    return null;
  }
  return sequelize.literal(`CAST('${formatted}' AS datetime2(3))`);
};

const deleteAttachmentFile = (fileName) => {
  if (!fileName) return;
  const safeName = path.basename(fileName);
  if (safeName !== fileName) return; // prevent directory traversal
  const filePath = path.join(UPLOADS_DIR, safeName);
  fs.unlink(filePath, (err) => {
    if (err && err.code !== "ENOENT") {
      console.warn("Failed to delete attachment", safeName, err.message);
    }
  });
};

const cleanupAttachmentIfOrphaned = async (
  fileName,
  excludeTaskId = null,
  transaction = null
) => {
  if (!fileName) return;
  const safeName = path.basename(fileName);
  if (safeName !== fileName) return;

  const where = { file_attachment: safeName };
  if (excludeTaskId) {
    where.id = { [Op.ne]: excludeTaskId };
  }

  try {
    const countOptions = { where };
    if (transaction) {
      countOptions.transaction = transaction;
    }
    const remaining = await STask.count(countOptions);
    if (remaining === 0) {
      deleteAttachmentFile(safeName);
    }
  } catch (err) {
    console.warn("Failed to inspect attachment references", err.message);
  }
};

// Helper: Notifications wrapper using Sequelize Notification
const Notifications = {
  async create({ userId, type, title, message, meta }) {
    try {
      await SNotification.create({
        user_id: userId,
        type: type || "info",
        title: title || "",
        message: message || null,
        metadata: meta ? JSON.stringify(meta) : null,
      });
    } catch (e) {
      // Keep behavior: best-effort notifications
      if (process.env.NODE_ENV !== "production") {
        console.warn("Notification create failed:", e?.message);
      }
    }
  },
};

const buildUserDisplayName = (user) => {
  if (!user) {
    return null;
  }
  const first = user.first_name || user.FirstName || "";
  const last = user.last_name || user.LastName || "";
  const display = [first, last].filter(Boolean).join(" ").trim();
  return display || null;
};

const mapTimelineEvents = (taskData) => {
  try {
    const assignerName = buildUserDisplayName(taskData?.givenBy) || "System";
    const timeline = [];

    if (taskData?.created_at) {
      timeline.push({
        id: `assigned-${taskData.id}`,
        status: "Assigned",
        remark: null,
        createdAt: taskData.created_at,
        createdBy: assignerName,
      });
    }

    const rawDelegations = Array.isArray(taskData?.delegations)
      ? taskData.delegations
      : [];
    const sortedDelegations = rawDelegations
      .slice()
      .sort((a, b) => {
        const aDate = new Date(a.activated_at || 0);
        const bDate = new Date(b.activated_at || 0);
        return aDate - bDate;
      });

  sortedDelegations.forEach((delegation) => {
    const delegatorName =
      buildUserDisplayName(delegation.delegator) || assignerName;
    const delegateeName =
      buildUserDisplayName(delegation.delegatee) || "Unassigned";
    const remarkParts = [`Delegated to ${delegateeName}`];
    if (delegation.remark) {
      remarkParts.push(delegation.remark);
    }

    timeline.push({
      id: `delegation-${delegation.id}`,
      status: "Delegated",
      remark: remarkParts.join(" — "),
      createdAt: delegation.activated_at,
      createdBy: delegatorName,
      targetUser: {
        id: delegation.delegated_to || delegation.delegatee?.id || null,
        name: delegateeName,
        email: delegation.delegatee?.email || null,
      },
    });

    if (delegation.released_at) {
      const releaseParts = [`Delegation released from ${delegateeName}`];
      if (delegation.remark) {
        releaseParts.push(delegation.remark);
      }

      timeline.push({
        id: `delegation-release-${delegation.id}`,
        status: "Delegation Released",
        remark: releaseParts.join(" — "),
        createdAt: delegation.released_at,
        createdBy: delegatorName,
        targetUser: {
          id: delegation.delegated_to || delegation.delegatee?.id || null,
          name: delegateeName,
          email: delegation.delegatee?.email || null,
        },
      });
    }
  });

  const rawActions = Array.isArray(taskData.actions) ? taskData.actions : [];
  const sortedActions = rawActions
    .slice()
    .sort((a, b) => {
      const aDate = new Date(a.created_at || a.createdAt || 0);
      const bDate = new Date(b.created_at || b.createdAt || 0);
      return aDate - bDate;
    });

  sortedActions.forEach((action) => {
    timeline.push({
      id: action.id,
      status: action.action,
      remark: action.remarks || null,
      createdAt: action.created_at || action.createdAt || null,
      createdBy:
        buildUserDisplayName(action.user) ||
        buildUserDisplayName(taskData.assignee) ||
        assignerName,
    });
  });

  return timeline.sort((a, b) => {
    const aDate = new Date(a.createdAt || 0);
    const bDate = new Date(b.createdAt || 0);
    return aDate - bDate;
  });
  } catch (err) {
    console.error("Error in mapTimelineEvents:", err?.message);
    return [];
  }
};

const formatTaskForViewer = (taskData, viewerId, context = {}) => {
  const normalizedViewerId =
    viewerId !== null && viewerId !== undefined ? String(viewerId) : null;
  const delegatedById = taskData?.delegated_by
    ? String(taskData.delegated_by)
    : null;
  const delegatedToId = taskData?.delegated_to
    ? String(taskData.delegated_to)
    : null;

  const isDelegatedToViewer =
    normalizedViewerId && delegatedToId
      ? normalizedViewerId === delegatedToId
      : false;
  const isDelegatedByViewer =
    normalizedViewerId && delegatedById
      ? normalizedViewerId === delegatedById
      : false;

  const originalStatus = taskData?.status || null;
  const originalDescription = taskData?.description || "";

  const normalizedOriginalStatus = originalStatus
    ? String(originalStatus).trim().toLowerCase()
    : "";

  let statusForUser = originalStatus || null;
  let descriptionForUser = originalDescription;

  const delegatedByDisplayName =
    buildUserDisplayName(context.delegatorUser) ||
    buildUserDisplayName(taskData?.delegator) ||
    buildUserDisplayName(context.givenByUser) ||
    buildUserDisplayName(taskData?.givenBy) ||
    null;

  const delegationNote =
    context.delegationNote !== undefined
      ? context.delegationNote
      : taskData?.delegation_note || null;

  let delegationMessage = null;

  if (isDelegatedToViewer) {
    if (!normalizedOriginalStatus) {
      statusForUser = "Pending";
    }

    const messageLines = [];
    if (delegatedByDisplayName) {
      messageLines.push(
        `This task is delegated to you by ${delegatedByDisplayName}.`
      );
    } else {
      messageLines.push("This task is delegated to you.");
    }
    if (delegationNote) {
      messageLines.push(`Delegation note: ${delegationNote}`);
    }

    delegationMessage = messageLines.join(" ");
    const appendedText = messageLines.join("\n");
    const prefix = descriptionForUser ? `${descriptionForUser}\n\n` : "";
    descriptionForUser = `${prefix}${appendedText}`;
  }

  return {
    statusForUser: statusForUser || null,
    originalStatus,
    descriptionForUser,
    originalDescription,
    isDelegatedToViewer,
    isDelegatedByViewer,
    delegationMessage,
    delegatedByDisplayName,
  };
};

// Backward-compat shim to reuse existing function names via Sequelize
const Task = {
  async create(data, options = {}) {
    const row = await STask.create(data, options);
    return row.id;
  },
  async getTaskById(id, options = {}) {
    return await STask.findByPk(id, options);
  },
  async updateTask(id, data, options = {}) {
    const updateOptions = { where: { id } };
    if (options.transaction) {
      updateOptions.transaction = options.transaction;
    }
    await STask.update(data, updateOptions);
  },
  async deleteTask(id, options = {}) {
    const destroyOptions = { where: { id } };
    if (options.transaction) {
      destroyOptions.transaction = options.transaction;
    }
    await STask.destroy(destroyOptions);
  },
  async updateGoogleSyncStatus(id, synced, googleTaskId, googleEventId, options = {}) {
    const updateOptions = { where: { id } };
    if (options.transaction) {
      updateOptions.transaction = options.transaction;
    }
    await STask.update(
      {
        synced_to_google: !!synced,
        google_task_id: googleTaskId || null,
        google_event_id: googleEventId || null,
      },
      updateOptions
    );
  },
  async clearInvalidGoogleTaskId(id, options = {}) {
    const updateOptions = { where: { id } };
    if (options.transaction) {
      updateOptions.transaction = options.transaction;
    }
    await STask.update({ google_task_id: null }, updateOptions);
  },
  async showData(userId = null) {
    const where = userId ? { assigned_by: userId } : {};
    const rows = await STask.findAll({
      where,
      include: [
        {
          model: SUser,
          as: "assignee",
          attributes: ["id", "first_name", "last_name", "email"],
        },
      ],
      order: [["created_at", "DESC"]],
    });
    // Preserve legacy shape additions (FirstName/LastName/email from assignee)
    return rows.map((r) => ({
      ...r.toJSON(),
      FirstName: r.assignee?.first_name,
      LastName: r.assignee?.last_name,
      email: r.assignee?.email,
    }));
  },
};

// Helpers for user/department lookups using Sequelize
async function findUserById(userId) {
  return await SUser.findByPk(userId);
}
async function findUserByEmail(email) {
  const normalizedEmail = normalizeEmailValue(email);
  if (!normalizedEmail) return null;
  return await SUser.findOne({
    where: where(fn("LOWER", col("email")), normalizedEmail),
  });
}
async function findUserByName(fullName) {
  if (!fullName) return null;
  const [first, ...rest] = String(fullName).trim().split(/\s+/);
  const last = rest.join(" ");
  return await SUser.findOne({
    where: { first_name: first || null, last_name: last || null },
  });
}
async function findDepartmentByName(name) {
  if (!name) return null;
  return await SDepartment.findOne({ where: { name } });
}

const normalizeAssigneeIdList = (incoming) => {
  if (incoming === null || incoming === undefined) {
    return [];
  }

  let raw = incoming;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      raw = parsed;
    } catch {
      raw = raw
        .split(/[,;\s]+/)
        .map((segment) => segment.trim())
        .filter(Boolean);
    }
  }

  if (!Array.isArray(raw)) {
    raw = [raw];
  }

  const seen = new Set();
  const result = [];
  for (const value of raw) {
    if (value === null || value === undefined) continue;
    const normalized = String(value).trim();
    if (!normalized) continue;
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }

  return result;
};

async function syncGroupAssignments({
  taskId,
  groupId,
  assigneeIds,
  sharedUpdate,
  statusForNew,
  assignedBy,
}) {
  if (!groupId) return;
  if (!Array.isArray(assigneeIds) || assigneeIds.length === 0) return;

  const uniqueAssignees = [];
  const seenAssignees = new Set();
  for (const id of assigneeIds) {
    if (id === null || id === undefined) continue;
    const key = String(id);
    if (seenAssignees.has(key)) continue;
    seenAssignees.add(key);
    uniqueAssignees.push(id);
  }

  if (uniqueAssignees.length === 0) return;

  const groupTasks = await STask.findAll({ where: { group_id: groupId } });

  const tasksByAssignee = new Map();
  groupTasks.forEach((row) => {
    tasksByAssignee.set(String(row.assigned_to), row);
  });

  const sanitizedUpdate = Object.fromEntries(
    Object.entries(sharedUpdate || {}).filter(([, value]) => value !== undefined)
  );

  for (const row of groupTasks) {
    const key = String(row.assigned_to);
    if (!seenAssignees.has(key) && String(row.id) !== String(taskId)) {
      const attachment = row.file_attachment;
      await Task.deleteTask(row.id);
      if (attachment) {
        await cleanupAttachmentIfOrphaned(attachment);
      }
    }
  }

  for (const assigneeId of uniqueAssignees) {
    const key = String(assigneeId);
    const existing = tasksByAssignee.get(key);
    if (existing) {
      if (String(existing.id) === String(taskId)) {
        continue;
      }
      await Task.updateTask(existing.id, {
        ...sanitizedUpdate,
        assigned_to: assigneeId,
        group_id: groupId,
      });
    } else {
      await Task.create({
        ...sanitizedUpdate,
        status: statusForNew,
        assigned_by: assignedBy,
        assigned_to: assigneeId,
        group_id: groupId,
      });
    }
  }

  try {
    const groupInstance = await SGroup.findByPk(groupId);
    if (groupInstance) {
      await groupInstance.setMembers(uniqueAssignees);
    }
  } catch (err) {
    console.warn(
      "Failed to synchronize group members during task update:",
      err.message
    );
  }
}

// Create a task and optionally sync to Google for the assigned user
const createTask = async (req, res) => {
  const {
    title,
    description,
    status,
    due_date,
    start_date,
    created_by, // legacy name; mapped to assigned_by
    assigned_to,
    assignees, // New: array of user IDs for multi-user assignment
    department_id,
    kpi,
    priority,
    project_id,
    group_id, // New field for group assignments
  } = req.body;

  const rawTaskAttachments = Array.isArray(req.taskAttachments)
    ? req.taskAttachments
    : Array.isArray(req.files?.taskAttachments)
    ? req.files.taskAttachments
    : [];

  const uploadsPool = [];
  if (req.file && req.file.filename) {
    uploadsPool.push(req.file);
  }
  for (const file of rawTaskAttachments) {
    if (file && file.filename) {
      uploadsPool.push(file);
    }
  }

  const uniqueUploadFiles = [];
  const seenUploadNames = new Set();
  for (const file of uploadsPool) {
    if (!file?.filename) continue;
    if (seenUploadNames.has(file.filename)) continue;
    seenUploadNames.add(file.filename);
    uniqueUploadFiles.push(file);
  }

  const primaryUpload = uniqueUploadFiles[0] || null;
  const uploadedFileName = primaryUpload ? primaryUpload.filename : null;
  const uploadedOriginalName = primaryUpload ? primaryUpload.originalname : null;

  let attachmentsBoundToTasks = false;
  const cleanupUploadedAttachments = () => {
    if (attachmentsBoundToTasks) {
      return;
    }
    uniqueUploadFiles.forEach((file) => {
      if (file?.filename) {
        deleteAttachmentFile(file.filename);
      }
    });
  };

  try {
    let normalizedDueDate;
    if (due_date !== undefined) {
      if (due_date === null) {
        normalizedDueDate = null;
      } else {
        const trimmedDueDate =
          typeof due_date === "string" ? due_date.trim() : due_date;
        if (trimmedDueDate === "") {
          normalizedDueDate = null;
        } else {
          const sqlDueDate = normalizeToSqlDate(trimmedDueDate);
          if (!sqlDueDate) {
            cleanupUploadedAttachments();
            return res
              .status(400)
              .json({ error: "Invalid due date format. Use YYYY-MM-DD." });
          }
          normalizedDueDate = sqlDueDate;
        }
      }
    }

    let normalizedStartDate = null;
    if (start_date !== undefined && start_date !== null) {
      const trimmed = typeof start_date === "string" ? start_date.trim() : start_date;
      if (trimmed === "") {
        normalizedStartDate = null;
      } else {
        const sqlDate = normalizeToSqlDate(trimmed);
        if (!sqlDate) {
          cleanupUploadedAttachments();
          return res
            .status(400)
            .json({ error: "Invalid start date format. Use YYYY-MM-DD." });
        }
        normalizedStartDate = sqlDate;
      }
    }

    let assignedUsers = [];
    let isGroupAssignment = false;
    let groupData = null; // Initialize groupData variable
    let autoCreatedGroupId = null; // Track auto-created group

    // Parse assignees if it's a JSON string (from FormData)
    let parsedAssignees = [];
    if (assignees) {
      try {
        parsedAssignees =
          typeof assignees === "string" ? JSON.parse(assignees) : assignees;
        if (!Array.isArray(parsedAssignees)) {
          parsedAssignees = [];
        }
      } catch (e) {
        parsedAssignees = [];
      }
    }

    // Check if this is a multi-user assignment (auto-create group)
    if (parsedAssignees.length > 1) {
      // Multiple users provided - auto-create a group
      isGroupAssignment = true;
      const groupName = `${title}_group`;
      
      // Create the group
      try {
        const newGroup = await SGroup.create({
          name: groupName,
          description: `Auto-created group for task "${title}"`,
          created_by: created_by || req.user?.userId || null,
        });
        
        autoCreatedGroupId = newGroup.id;

        // Add all assignees to the group
        const usersToAdd = [];
        for (const userId of parsedAssignees) {
          const user = await findUserById(userId);
          if (user) {
            usersToAdd.push(user);
          }
        }

        if (usersToAdd.length > 0) {
          await newGroup.setMembers(usersToAdd);
          assignedUsers = usersToAdd;
          groupData = {
            id: newGroup.id,
            name: newGroup.name,
            members: usersToAdd.map((m) => m.toJSON()),
          };
        } else {
          cleanupUploadedAttachments();
          return res
            .status(400)
            .json({ error: "No valid users found for group assignment" });
        }
      } catch (err) {
        console.error("Error creating auto-group:", err);
        cleanupUploadedAttachments();
        return res
          .status(500)
          .json({ error: "Failed to create group for multi-user assignment" });
      }
    } else if (group_id) {
      // Existing group assignment
      isGroupAssignment = true;
      // Fetch group with members via Sequelize
      const group = await SGroup.findByPk(group_id, {
        include: [{ model: SUser, as: "members" }],
      });
      if (group && group.members && group.members.length > 0) {
        groupData = {
          id: group.id,
          name: group.name,
          members: group.members.map((m) => m.toJSON()),
        };
        assignedUsers = group.members;
      } else {
        cleanupUploadedAttachments();
        return res
          .status(400)
          .json({ error: "Group not found or has no members" });
      }
    } else if (assigned_to) {
      // Single user assignment
      const assignedUser = await findUserById(assigned_to);
      if (assignedUser) {
        assignedUsers = [assignedUser];
      }
    } else {
      cleanupUploadedAttachments();
      return res
        .status(400)
        .json({
          error:
            "Either assigned_to, assignees array, or group_id must be provided",
        });
    }

    const createdTasks = [];
    const creatorUser = created_by
      ? await findUserById(created_by)
      : req.user
      ? await findUserById(req.user.userId)
      : null;

    if (!Array.isArray(assignedUsers) || assignedUsers.length === 0) {
      cleanupUploadedAttachments();
      return res
        .status(400)
        .json({ error: "No valid assignees were provided" });
    }

    // Create tasks for each assigned user
    for (const assignedUser of assignedUsers) {
      const taskData = {
        title,
        description,
        status,
        due_date: toSqlDateOnly(normalizedDueDate),
        start_date: toSqlDateOnly(normalizedStartDate),
        assigned_by: created_by || req.user?.userId,
        assigned_to: assignedUser.id,
        department_id,
        kpi,
        priority,
        project_id: project_id || null,
        file_attachment: uploadedFileName,
        group_id: autoCreatedGroupId || group_id || null, // Link to group
      };

      // Create task in database
      const createdTaskId = await Task.create(taskData);

      console.log("creaetdTaskId", createdTaskId);

      if (!attachmentsBoundToTasks && uniqueUploadFiles.length > 0) {
        attachmentsBoundToTasks = true;
      }

      // Get the created task details
      const createdTask = await Task.getTaskById(createdTaskId);

      if (createdTask) {
        createdTasks.push(createdTask);

        if (uniqueUploadFiles.length > 0) {
          try {
            const actionActorId =
              creatorUser?.id ||
              created_by ||
              req.user?.userId ||
              assignedUser.id ||
              null;

            const creationAction = await STaskAction.create({
              task_id: createdTask.id,
              user_id: actionActorId,
              action: status || "Pending",
              remarks: null,
            });

            await STaskActionAttachment.bulkCreate(
              uniqueUploadFiles.map((file) => ({
                task_action_id: creationAction.id,
                file_name: file.filename,
                original_name: file.originalname || null,
                mime_type: file.mimetype || null,
                file_size: file.size || null,
              }))
            );
          } catch (attachmentErr) {
            console.error(
              "Failed to persist task creation attachments:",
              attachmentErr.message
            );
          }
        }

        // Send assignment email
        if (assignedUser.email) {
          const startDateDisplay = formatDateForDisplay(
            createdTask.start_date || normalizedStartDate
          );
          const mailDetails = {
            taskName: createdTask.title,
            targetDate: createdTask.due_date
              ? new Date(createdTask.due_date).toLocaleDateString()
              : "-",
            assignedBy: creatorUser
              ? `${creatorUser.first_name || creatorUser.FirstName || ""} ${
                  creatorUser.last_name || creatorUser.LastName || ""
                }`.trim()
              : "Unknown",
            assignedDate: createdTask.created_at
              ? new Date(createdTask.created_at).toLocaleDateString()
              : new Date().toLocaleDateString(),
            employeeName: `${
              assignedUser.first_name || assignedUser.FirstName || ""
            } ${assignedUser.last_name || assignedUser.LastName || ""}`.trim(),
            taskSummary: createdTask.description || "",
            priority: createdTask.priority || priority || null,
            startDate: startDateDisplay,
            // Add group information if this is a group assignment
            isGroupAssignment,
            groupName:
              isGroupAssignment && groupData ? groupData.name : undefined,
            groupMembers:
              isGroupAssignment && groupData
                ? groupData.members
                    ?.map((m) =>
                      `${m.first_name || m.FirstName || ""} ${
                        m.last_name || m.LastName || ""
                      }`.trim()
                    )
                    .join(", ")
                : undefined,
          };

          await sendTaskAssignmentEmail(assignedUser.email, mailDetails, {
            fromName: creatorUser
              ? `${creatorUser.first_name || creatorUser.FirstName || ""} ${
                  creatorUser.last_name || creatorUser.LastName || ""
                }`.trim()
              : undefined,
            fromEmail: creatorUser?.email,
          });
        }

        // Add user to project membership if project specified
        if (project_id) {
          try {
            await ProjectMember.findOrCreate({
              where: {
                project_id: String(project_id),
                user_id: String(assignedUser.id),
              },
            });
          } catch (e) {
            if (process.env.NODE_ENV !== "production") {
              console.warn("Failed to add project member:", e.message);
            }
          }
        }

        // Persist notification for assignee
        try {
          await Notifications.create({
            userId: assignedUser.id,
            type: "task_assigned",
            title: "New task assigned",
            message: createdTask.title
              ? `"${createdTask.title}" has been assigned to you.`
              : "A new task has been assigned to you.",
            meta: {
              taskId: createdTask.id,
              taskTitle: createdTask.title,
              assignedToId: assignedUser.id,
              assignerName: creatorUser
                ? `${creatorUser.first_name || creatorUser.FirstName || ""} ${
                    creatorUser.last_name || creatorUser.LastName || ""
                  }`.trim()
                : undefined,
            },
          });
        } catch (e) {
          console.error(
            "Notification create (task_assigned) failed:",
            e?.message
          );
        }

        // Sync to Google services asynchronously (non-blocking)
        GoogleService.syncTaskToGoogle(
          createdTask.id,
          createdTask,
          assignedUser.id
        )
          .then(async (syncResults) => {
            try {
              if (syncResults && syncResults.success) {
                // Update task with Google sync status
                await Task.updateGoogleSyncStatus(
                  createdTask.id,
                  true,
                  syncResults.googleTaskId,
                  syncResults.googleEventId
                );
              }
            } catch (updateError) {
              console.error("Error updating Google sync status:", updateError.message);
            }
          })
          .catch((error) => {
            // Don't block task creation - just log the error
            if (process.env.NODE_ENV !== "production") {
              console.error("Error syncing task to Google:", error.message);
            }
          });
      }
    }

    const message = isGroupAssignment
      ? `Task created successfully for ${createdTasks.length} group members`
      : "Task created successfully";

    const responsePayload = {
      message,
      createdTasks: createdTasks.length,
      isGroupAssignment,
      groupName: isGroupAssignment && groupData ? groupData.name : undefined,
      groupId: autoCreatedGroupId || group_id || undefined, // Include group ID
      autoCreatedGroup: !!autoCreatedGroupId, // Flag to indicate auto-creation
    };

    if (uploadedFileName) {
      responsePayload.attachment = uploadedFileName;
      responsePayload.attachmentOriginalName =
        uploadedOriginalName || uploadedFileName;
    }

    res.status(201).json(responsePayload);
  } catch (err) {
    console.error("Error in createTask:", err);
    if (!attachmentsBoundToTasks) {
      cleanupUploadedAttachments();
    }
    res.status(500).json({ error: "Database error: " + err.message });
  }
};

const displayData = async (req, res) => {
  try {
    const userId =
      req.params.userId || req.query.userId || req.user?.userId || null;

    const whereClause = userId
      ? {
          [Op.or]: [{ assigned_by: userId }, { delegated_by: userId }],
        }
      : {};

    const rows = await STask.findAll({
      where: whereClause,
      include: [
        {
          model: SUser,
          as: "assignee",
          attributes: ["id", "first_name", "last_name", "email"],
        },
        {
          model: SUser,
          as: "delegator",
          attributes: ["id", "first_name", "last_name", "email"],
        },
        {
          model: SUser,
          as: "delegatee",
          attributes: ["id", "first_name", "last_name", "email"],
        },
        {
          model: SProject,
          as: "project",
          attributes: ["id", "name", "department_id"],
        },
        {
          model: STaskDelegation,
          as: "delegations",
          attributes: [
            "id",
            "task_id",
            "delegated_by",
            "delegated_to",
            "remark",
            "activated_at",
            "released_at",
          ],
          include: [
            {
              model: SUser,
              as: "delegator",
              attributes: ["id", "first_name", "last_name", "email"],
            },
            {
              model: SUser,
              as: "delegatee",
              attributes: ["id", "first_name", "last_name", "email"],
            },
          ],
        },
      ],
      order: [["created_at", "DESC"]],
    });

    const normalizedUserId = userId ? String(userId) : null;

    const result = rows.map((row) => {
      const json = row.toJSON();
      const delegatedByUserId = json.delegated_by ? String(json.delegated_by) : null;
      const delegatedToUserId = json.delegated_to ? String(json.delegated_to) : null;

      const trail = Array.isArray(json.delegations)
        ? json.delegations
            .slice()
            .sort((a, b) => {
              const aDate = new Date(a.activated_at || 0);
              const bDate = new Date(b.activated_at || 0);
              return aDate - bDate;
            })
            .map((entry) => ({
              id: entry.id,
              delegatedBy: buildUserDisplayName(entry.delegator),
              delegatedTo: buildUserDisplayName(entry.delegatee),
              delegatedById: entry.delegated_by || null,
              delegatedToId: entry.delegated_to || null,
              remark: entry.remark || null,
              activatedAt: entry.activated_at || null,
              releasedAt: entry.released_at || null,
            }))
        : [];

      return {
        ...json,
        FirstName: row.assignee?.first_name,
        LastName: row.assignee?.last_name,
        email: row.assignee?.email,
        DelegatedByFirstName: row.delegator?.first_name || null,
        DelegatedByLastName: row.delegator?.last_name || null,
        DelegatedByEmail: row.delegator?.email || null,
        DelegatedToFirstName: row.delegatee?.first_name || null,
        DelegatedToLastName: row.delegatee?.last_name || null,
        DelegatedToEmail: row.delegatee?.email || null,
        project_name: row.project?.name,
        isDelegatedByMe:
          normalizedUserId && delegatedByUserId
            ? normalizedUserId === delegatedByUserId
            : false,
        isDelegatedToMe:
          normalizedUserId && delegatedToUserId
            ? normalizedUserId === delegatedToUserId
            : false,
        delegationTrail: trail,
      };
    });

    res.json(result);
  } catch (err) {
    console.error("Error fetching user tasks:", err);
    res.status(500).json({ error: "Database error" });
  }
};

const displayTask = async (req, res) => {
  const userId =
    req.params.userId || req.query.userId || req.user?.userId || null;

  try {
    const rows = await STask.findAll({
      where: userId
        ? {
            [Op.or]: [{ assigned_by: userId }, { delegated_by: userId }],
          }
        : {},
      include: [
        {
          model: SUser,
          as: "givenBy",
          attributes: ["first_name", "last_name", "email"],
        },
        {
          model: SUser,
          as: "assignee",
          attributes: ["first_name", "last_name", "email"],
        },
        {
          model: SUser,
          as: "delegator",
          attributes: ["id", "first_name", "last_name", "email"],
        },
        {
          model: SUser,
          as: "delegatee",
          attributes: ["id", "first_name", "last_name", "email"],
        },
        {
          model: SProject,
          as: "project",
          attributes: ["id", "name", "department_id"],
        },
        {
          model: STaskDelegation,
          as: "delegations",
          attributes: [
            "id",
            "task_id",
            "delegated_by",
            "delegated_to",
            "remark",
            "activated_at",
            "released_at",
          ],
          include: [
            {
              model: SUser,
              as: "delegator",
              attributes: ["id", "first_name", "last_name", "email"],
            },
            {
              model: SUser,
              as: "delegatee",
              attributes: ["id", "first_name", "last_name", "email"],
            },
          ],
        },
      ],
      order: [["created_at", "DESC"]],
    });

    const normalizedUserId = userId ? String(userId) : null;

    const result = rows.map((row) => {
      const json = row.toJSON();
      const delegatedByUserId = json.delegated_by ? String(json.delegated_by) : null;
      const delegatedToUserId = json.delegated_to ? String(json.delegated_to) : null;

      const trail = Array.isArray(json.delegations)
        ? json.delegations
            .slice()
            .sort((a, b) => {
              const aDate = new Date(a.activated_at || 0);
              const bDate = new Date(b.activated_at || 0);
              return aDate - bDate;
            })
            .map((entry) => ({
              id: entry.id,
              delegatedBy: buildUserDisplayName(entry.delegator),
              delegatedTo: buildUserDisplayName(entry.delegatee),
              delegatedById: entry.delegated_by || null,
              delegatedToId: entry.delegated_to || null,
              remark: entry.remark || null,
              activatedAt: entry.activated_at || null,
              releasedAt: entry.released_at || null,
            }))
        : [];

      return {
        ...json,
        GivenByFirstName: row.givenBy?.first_name,
        GivenByLastName: row.givenBy?.last_name,
        GivenByEmail: row.givenBy?.email,
        FirstName: row.assignee?.first_name,
        LastName: row.assignee?.last_name,
        email: row.assignee?.email,
        DelegatedByFirstName: row.delegator?.first_name || null,
        DelegatedByLastName: row.delegator?.last_name || null,
        DelegatedByEmail: row.delegator?.email || null,
        DelegatedToFirstName: row.delegatee?.first_name || null,
        DelegatedToLastName: row.delegatee?.last_name || null,
        DelegatedToEmail: row.delegatee?.email || null,
        project_name: row.project?.name,
        isDelegatedByMe:
          normalizedUserId && delegatedByUserId
            ? normalizedUserId === delegatedByUserId
            : false,
        isDelegatedToMe:
          normalizedUserId && delegatedToUserId
            ? normalizedUserId === delegatedToUserId
            : false,
        delegationTrail: trail,
      };
    });

    res.json(result);
  } catch (err) {
    console.error("Error fetching tasks:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};

const displayMyTask = async (req, res) => {
  const userId =
    req.params.userId || req.query.userId || req.user?.userId || null;

  try {
    const whereClause = userId
      ? {
          [Op.or]: [
            { assigned_to: userId },
            { delegated_by: userId },
            { delegated_to: userId },
          ],
        }
      : {};

    const rows = await STask.findAll({
      where: whereClause,
      include: [
        {
          model: SUser,
          as: "givenBy",
          attributes: ["first_name", "last_name", "email"],
        },
        {
          model: SUser,
          as: "assignee",
          attributes: ["first_name", "last_name", "email"],
        },
        {
          model: SUser,
          as: "delegator",
          attributes: ["first_name", "last_name", "email"],
        },
        {
          model: SUser,
          as: "delegatee",
          attributes: ["first_name", "last_name", "email"],
        },
        {
          model: SProject,
          as: "project",
          attributes: ["id", "name", "department_id"],
        },
        {
          model: STaskDelegation,
          as: "delegations",
          attributes: [
            "id",
            "task_id",
            "delegated_by",
            "delegated_to",
            "remark",
            "activated_at",
            "released_at",
          ],
          include: [
            {
              model: SUser,
              as: "delegator",
              attributes: ["id", "first_name", "last_name", "email"],
            },
            {
              model: SUser,
              as: "delegatee",
              attributes: ["id", "first_name", "last_name", "email"],
            },
          ],
        },
      ],
      order: [["created_at", "DESC"]],
    });

    const normalizedRequestUser = userId ? String(userId) : null;

    const result = rows.map((row) => {
      const json = row.toJSON();

      const trail = Array.isArray(json.delegations)
        ? json.delegations
            .slice()
            .sort((a, b) => {
              const aDate = new Date(a.activated_at || 0);
              const bDate = new Date(b.activated_at || 0);
              return aDate - bDate;
            })
            .map((entry) => ({
              id: entry.id,
              delegatedBy: buildUserDisplayName(entry.delegator),
              delegatedTo: buildUserDisplayName(entry.delegatee),
              delegatedById: entry.delegated_by || null,
              delegatedToId: entry.delegated_to || null,
              remark: entry.remark || null,
              activatedAt: entry.activated_at || null,
              releasedAt: entry.released_at || null,
            }))
        : [];

      const decorated = formatTaskForViewer(json, normalizedRequestUser, {
        delegatorUser: row.delegator,
        givenByUser: row.givenBy,
        delegationNote: json.delegation_note,
      });

      return {
        ...json,
        status: decorated.statusForUser,
        statusForCurrentUser: decorated.statusForUser,
        originalStatus: decorated.originalStatus,
        description: decorated.descriptionForUser,
        descriptionForCurrentUser: decorated.descriptionForUser,
        originalDescription: decorated.originalDescription,
        GivenByFirstName: row.givenBy?.first_name,
        GivenByLastName: row.givenBy?.last_name,
        GivenByEmail: row.givenBy?.email,
        FirstName: row.assignee?.first_name,
        LastName: row.assignee?.last_name,
        email: row.assignee?.email,
        DelegatedByFirstName: row.delegator?.first_name || null,
        DelegatedByLastName: row.delegator?.last_name || null,
        DelegatedByEmail: row.delegator?.email || null,
        DelegatedToFirstName: row.delegatee?.first_name || null,
        DelegatedToLastName: row.delegatee?.last_name || null,
        DelegatedToEmail: row.delegatee?.email || null,
        project_name: row.project?.name,
        delegatedByDisplayName: decorated.delegatedByDisplayName,
        delegationMessage: decorated.delegationMessage,
        isDelegatedByMe: decorated.isDelegatedByViewer,
        isDelegatedToMe: decorated.isDelegatedToViewer,
        delegationTrail: trail,
      };
    });

    res.json(result);
  } catch (err) {
    console.error("Error fetching my tasks:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Display tasks of all subordinates (l1 and l2 reports),
// including department/project scoped access based on role permissions
const displaySubordinateTasks = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    // Gather subordinates up to 2 levels deep (direct and indirect reports)
    let levelIds = [userId];
    const subIds = new Set();
    const level1Ids = new Set();
    const level2Ids = new Set();
    for (let i = 0; i < 2; i++) {
      // Find users whose l1 or l2 manager is in current levelIds
      const next = await SUser.findAll({
        where: {
          [Op.or]: [{ l1_manager_id: levelIds }, { l2_manager_id: levelIds }],
        },
        attributes: ["id"],
      });
      const nextIds = next.map((u) => u.id).filter((id) => id && id !== userId);
      // Track hierarchy levels
      if (i === 0) nextIds.forEach((id) => level1Ids.add(id));
      if (i === 1) nextIds.forEach((id) => level2Ids.add(id));
      nextIds.forEach((id) => subIds.add(id));
      levelIds = nextIds;
      if (levelIds.length === 0) break;
    }
    const userScopeIds = Array.from(subIds);

    const userRoles = await SRole.findAll({
      where: { assigned_user_id: userId },
      include: [{ model: SPermission, as: "permission", attributes: ["name"] }],
    });

    const scopeMatrix = aggregateScopes(userRoles);
    const viewDeptIds = Array.from(scopeMatrix.department.view);
    const viewProjIds = Array.from(scopeMatrix.project.view);
    const viewDeptSet = new Set(viewDeptIds);
    const viewProjSet = new Set(viewProjIds);
    const editDeptIds = new Set(scopeMatrix.department.edit);
    const editProjIds = new Set(scopeMatrix.project.edit);
    const deleteDeptIds = new Set(scopeMatrix.department.delete);
    const deleteProjIds = new Set(scopeMatrix.project.delete);

    const orConditions = [];
    if (!scopeMatrix.global.view) {
      if (userScopeIds.length) {
        orConditions.push({ assigned_to: userScopeIds });
      }
      if (viewProjIds.length) {
        orConditions.push({ project_id: viewProjIds });
      }
      if (viewDeptIds.length) {
        orConditions.push({ "$assignee.department_id$": viewDeptIds });
        orConditions.push({ "$project.department_id$": viewDeptIds });
      }
    }

    let whereCond;
    if (scopeMatrix.global.view) {
      whereCond = {};
    } else if (orConditions.length) {
      whereCond = { [Op.or]: orConditions };
    } else if (userScopeIds.length) {
      whereCond = { assigned_to: userScopeIds };
    } else {
      whereCond = { id: null };
    }

    const tasks = await STask.findAll({
      where: whereCond,
      include: [
        {
          model: SUser,
          as: "assignee",
          attributes: [
            "id",
            "first_name",
            "last_name",
            "email",
            "department_id",
          ],
        },
        {
          model: SUser,
          as: "givenBy",
          attributes: ["first_name", "last_name"],
        },
        {
          model: SUser,
          as: "delegator",
          attributes: ["id", "first_name", "last_name", "email"],
        },
        {
          model: SUser,
          as: "delegatee",
          attributes: ["id", "first_name", "last_name", "email"],
        },
        {
          model: SProject,
          as: "project",
          attributes: ["id", "name", "department_id"],
        },
        {
          model: STaskDelegation,
          as: "delegations",
          attributes: [
            "id",
            "task_id",
            "delegated_by",
            "delegated_to",
            "remark",
            "activated_at",
            "released_at",
          ],
          include: [
            {
              model: SUser,
              as: "delegator",
              attributes: ["id", "first_name", "last_name", "email"],
            },
            {
              model: SUser,
              as: "delegatee",
              attributes: ["id", "first_name", "last_name", "email"],
            },
          ],
        },
      ],
      order: [["created_at", "DESC"]],
    });

    const result = tasks.map((t) => {
      const json = t.toJSON();
      const assigneeDepartmentId = json.assignee?.department_id || null;
      const projectDepartmentId = json.project?.department_id || null;
      const taskDepartmentId = projectDepartmentId || assigneeDepartmentId;
      const taskProjectId = json.project?.id || json.project_id || null;

      const normalizedDeptId = taskDepartmentId
        ? String(taskDepartmentId)
        : null;
      const normalizedProjectId = taskProjectId ? String(taskProjectId) : null;

      const canEdit =
        scopeMatrix.global.edit ||
        (normalizedDeptId && editDeptIds.has(normalizedDeptId)) ||
        (normalizedProjectId && editProjIds.has(normalizedProjectId));

      const canDelete =
        scopeMatrix.global.delete ||
        (normalizedDeptId && deleteDeptIds.has(normalizedDeptId)) ||
        (normalizedProjectId && deleteProjIds.has(normalizedProjectId));

      return {
        ...json,
        canEdit,
        canDelete,
        FirstName: json.assignee?.first_name,
        LastName: json.assignee?.last_name,
        email: json.assignee?.email,
        GivenByFirstName: json.givenBy?.first_name,
        GivenByLastName: json.givenBy?.last_name,
        DelegatedByFirstName: json.delegator?.first_name || null,
        DelegatedByLastName: json.delegator?.last_name || null,
        DelegatedByEmail: json.delegator?.email || null,
        DelegatedToFirstName: json.delegatee?.first_name || null,
        DelegatedToLastName: json.delegatee?.last_name || null,
        DelegatedToEmail: json.delegatee?.email || null,
        project_name: json.project?.name,
        hierarchyLevel: level1Ids.has(json.assigned_to)
          ? 1
          : level2Ids.has(json.assigned_to)
          ? 2
          : null,
        scopeMeta: {
          viaDepartment: normalizedDeptId
            ? viewDeptSet.has(normalizedDeptId)
            : false,
          viaProject: normalizedProjectId
            ? viewProjSet.has(normalizedProjectId)
            : false,
        },
        delegationTrail: Array.isArray(json.delegations)
          ? json.delegations
              .slice()
              .sort((a, b) => {
                const aDate = new Date(a.activated_at || 0);
                const bDate = new Date(b.activated_at || 0);
                return aDate - bDate;
              })
              .map((entry) => ({
                id: entry.id,
                delegatedBy: buildUserDisplayName(entry.delegator),
                delegatedTo: buildUserDisplayName(entry.delegatee),
                delegatedById: entry.delegated_by || null,
                delegatedToId: entry.delegated_to || null,
                remark: entry.remark || null,
                activatedAt: entry.activated_at || null,
                releasedAt: entry.released_at || null,
              }))
          : [],
      };
    });
    res.json(result);
  } catch (err) {
    console.error("Error fetching subordinate tasks:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};

// New method to manually sync a task to Google
const syncTaskToGoogle = async (req, res) => {
  try {
    const { taskId } = req.params;
    const task = await Task.getTaskById(taskId);

    if (!task) {
      return res.status(404).json({ message: "Task not found" });
    }

    if (!task.assigned_to) {
      return res
        .status(400)
        .json({ message: "Task is not assigned to anyone" });
    }

    const syncResults = await GoogleService.syncTaskToGoogle(
      taskId,
      task,
      task.assigned_to
    );

    if (syncResults.success) {
      await Task.updateGoogleSyncStatus(
        taskId,
        true,
        syncResults.googleTaskId,
        syncResults.googleEventId
      );
      res.json({
        message: "Task synced to Google successfully",
        googleTaskId: syncResults.googleTaskId,
        googleEventId: syncResults.googleEventId,
      });
    } else {
      res.status(400).json({ message: "Failed to sync task to Google" });
    }
  } catch (err) {
    console.error("Error syncing task to Google:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};

const getTaskById = async (req, res) => {
  const taskId = req.params.taskId;
  const viewerId = req.user?.userId ? String(req.user.userId) : null;

  try {
    // Fetch task with actions and delegation children
    const task = await STask.findByPk(taskId, {
      include: [
        {
          model: STaskAction,
          as: "actions",
          include: [
            {
              model: SUser,
              as: "user",
              attributes: ["id", "first_name", "last_name"],
            },
            {
              model: STaskActionAttachment,
              as: "attachments",
              attributes: [
                "id",
                "file_name",
                "original_name",
                "mime_type",
                "file_size",
                "created_at",
              ],
            },
          ],
        },
        {
          model: SUser,
          as: "assignee",
          attributes: ["id", "first_name", "last_name", "email"],
        },
        {
          model: SUser,
          as: "givenBy",
          attributes: ["id", "first_name", "last_name", "email"],
        },
        {
          model: SUser,
          as: "delegator",
          attributes: ["id", "first_name", "last_name", "email"],
        },
        {
          model: SUser,
          as: "delegatee",
          attributes: ["id", "first_name", "last_name", "email"],
        },
        {
          model: STaskDelegation,
          as: "delegations",
          attributes: [
            "id",
            "task_id",
            "delegated_by",
            "delegated_to",
            "remark",
            "activated_at",
            "released_at",
          ],
          include: [
            {
              model: SUser,
              as: "delegator",
              attributes: ["id", "first_name", "last_name", "email"],
            },
            {
              model: SUser,
              as: "delegatee",
              attributes: ["id", "first_name", "last_name", "email"],
            },
          ],
        },
        {
          model: STask,
          as: "delegatedChildren",
          include: [
            {
              model: SUser,
              as: "assignee",
              attributes: ["id", "first_name", "last_name", "email"],
            },
          ],
        },
      ],
      order: [],
    });

    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    const taskJson = task.toJSON();

    const primaryDecorated = formatTaskForViewer(taskJson, viewerId, {
      delegatorUser: task.delegator,
      givenByUser: task.givenBy,
      delegationNote: taskJson.delegation_note,
    });

    const primaryTask = {
      ...taskJson,
      status: primaryDecorated.statusForUser,
      statusForCurrentUser: primaryDecorated.statusForUser,
      originalStatus: primaryDecorated.originalStatus,
      description: primaryDecorated.descriptionForUser,
      descriptionForCurrentUser: primaryDecorated.descriptionForUser,
      originalDescription: primaryDecorated.originalDescription,
      isDelegatedToMe: primaryDecorated.isDelegatedToViewer,
      isDelegatedByMe: primaryDecorated.isDelegatedByViewer,
      delegationMessage: primaryDecorated.delegationMessage,
      delegatedByDisplayName: primaryDecorated.delegatedByDisplayName,
    };

    let siblingRecords = [];
    if (taskJson.group_id) {
      siblingRecords = await STask.findAll({
        where: { group_id: taskJson.group_id },
        include: [
          {
            model: STaskAction,
            as: "actions",
            include: [
              {
                model: SUser,
                as: "user",
                attributes: ["id", "first_name", "last_name"],
              },
              {
                model: STaskActionAttachment,
                as: "attachments",
                attributes: [
                  "id",
                  "file_name",
                  "original_name",
                  "mime_type",
                  "file_size",
                  "created_at",
                ],
              },
            ],
          },
          {
            model: SUser,
            as: "assignee",
            attributes: ["id", "first_name", "last_name", "email"],
          },
          {
            model: SUser,
            as: "givenBy",
            attributes: ["id", "first_name", "last_name", "email"],
          },
          {
            model: SUser,
            as: "delegator",
            attributes: ["id", "first_name", "last_name", "email"],
          },
          {
            model: SUser,
            as: "delegatee",
            attributes: ["id", "first_name", "last_name", "email"],
          },
          {
            model: STaskDelegation,
            as: "delegations",
            attributes: [
              "id",
              "task_id",
              "delegated_by",
              "delegated_to",
              "remark",
              "activated_at",
              "released_at",
            ],
            include: [
              {
                model: SUser,
                as: "delegator",
                attributes: ["id", "first_name", "last_name", "email"],
              },
              {
                model: SUser,
                as: "delegatee",
                attributes: ["id", "first_name", "last_name", "email"],
              },
            ],
          },
        ],
        order: [["created_at", "ASC"]],
      });
    }

    const siblingPlain = siblingRecords
      .filter((row) => String(row.id) !== String(taskJson.id))
      .map((row) => row.toJSON());

    const decoratedSiblings = siblingPlain.map((entry) => {
      const decorated = formatTaskForViewer(entry, viewerId, {
        delegatorUser: entry.delegator,
        givenByUser: entry.givenBy,
        delegationNote: entry.delegation_note,
      });
      return {
        ...entry,
        status: decorated.statusForUser,
        statusForCurrentUser: decorated.statusForUser,
        originalStatus: decorated.originalStatus,
        description: decorated.descriptionForUser,
        descriptionForCurrentUser: decorated.descriptionForUser,
        originalDescription: decorated.originalDescription,
        isDelegatedToMe: decorated.isDelegatedToViewer,
        isDelegatedByMe: decorated.isDelegatedByViewer,
        delegationMessage: decorated.delegationMessage,
        delegatedByDisplayName: decorated.delegatedByDisplayName,
      };
    });

    const combinedTasks = [primaryTask, ...decoratedSiblings];

    const assignees = combinedTasks
      .map((entry) => {
        const timeline = mapTimelineEvents(entry);
        return {
          taskId: entry.id,
          userId: entry.assigned_to,
          name: buildUserDisplayName(entry.assignee) || "Unassigned",
          email: entry.assignee?.email || null,
          status: entry.status,
          dueDate: entry.due_date,
          createdAt: entry.created_at,
          groupId: entry.group_id || null,
          isCurrent: String(entry.id) === String(taskJson.id),
          timeline,
        };
      })
      .sort((a, b) => {
        if (a.isCurrent && !b.isCurrent) return -1;
        if (!a.isCurrent && b.isCurrent) return 1;
        return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      });

    const actions = (taskJson.actions || [])
      .slice()
      .sort((a, b) => {
        const aDate = new Date(a.created_at || 0);
        const bDate = new Date(b.created_at || 0);
        return aDate - bDate;
      })
      .map((a) => ({
        id: a.id,
        status: a.action,
        remark: a.remarks,
        createdAt: a.created_at,
        createdBy: buildUserDisplayName(a.user) || "System",
        attachments: Array.isArray(a.attachments)
          ? a.attachments.map((att) => ({
              id: att.id,
              fileName: att.file_name,
              originalName: att.original_name,
              mimeType: att.mime_type,
              fileSize: att.file_size,
              createdAt: att.created_at,
            }))
          : [],
      }));

    const assigneeFirst = taskJson.assignee?.first_name || null;
    const assigneeLast = taskJson.assignee?.last_name || null;
    const givenByFirst = taskJson.givenBy?.first_name || null;
    const givenByLast = taskJson.givenBy?.last_name || null;

    // Process delegation children
    const delegationChildrenPlain = Array.isArray(taskJson.delegatedChildren)
      ? taskJson.delegatedChildren.map((child) => ({
          id: child.id,
          title: child.title,
          description: child.description,
          status: child.status,
          due_date: child.due_date,
          start_date: child.start_date,
          created_at: child.created_at,
          assigned_to: child.assigned_to,
          assignee: child.assignee
            ? {
                id: child.assignee.id,
                first_name: child.assignee.first_name,
                last_name: child.assignee.last_name,
                email: child.assignee.email,
              }
            : null,
        }))
      : [];

    const responsePrimaryTask = { ...primaryTask };
    delete responsePrimaryTask.delegationChildrenMeta;

    res.json({
      ...primaryTask,
      actions,
      assignees,
      delegationChildren: delegationChildrenPlain,
      assignee_email: taskJson.assignee?.email || null,
      assignee_name: buildUserDisplayName(taskJson.assignee),
      given_by_email: taskJson.givenBy?.email || null,
      given_by_name: buildUserDisplayName(taskJson.givenBy),
      FirstName: assigneeFirst,
      LastName: assigneeLast,
      GivenByFirstName: givenByFirst,
      GivenByLastName: givenByLast,
    });
  } catch (error) {
    console.error("Error fetching task:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

const updateTask = async (req, res) => {
  const taskId = req.params.taskId;
  const {
    title,
    description,
    status,
    priority,
    due_date,
    start_date,
    assigned_to,
    department_id,
    kpi,
    project_id,
    statusRemark,
    assignees,
    group_id: incomingGroupId,
    delegate_to,
    delegateTo,
    delegation_note,
    delegationNote,
  } = req.body;

  const newFileName = req.file ? req.file.filename : null;
  const newFileOriginalName = req.file ? req.file.originalname : null;
  const removeAttachment =
    req.body?.remove_attachment === "true" ||
    req.body?.removeAttachment === "true";
  const statusAttachmentFiles = Array.isArray(
    req.files?.statusAttachments
  )
    ? req.files.statusAttachments
    : [];

  const permissionGrant = req.taskPermissionGrant;

  const trimmedStatusRemark =
    typeof statusRemark === "string" ? statusRemark.trim() : "";
  const hasStatusRemarkText = trimmedStatusRemark.length > 0;
  const hasStatusAttachments = statusAttachmentFiles.length > 0;
  let statusActionRecord = null;
  let delegationRecord = null;
  let delegationReleaseTimestamp = null;
  let delegationActivatedAt = null;
  let delegationActivatedLiteral = null;
  const rawDelegationNote =
    typeof delegation_note === "string"
      ? delegation_note
      : typeof delegationNote === "string"
      ? delegationNote
      : null;
  const trimmedDelegationNote = rawDelegationNote
    ? rawDelegationNote.trim()
    : null;
  const rawDelegateToValue =
    delegate_to !== undefined && delegate_to !== null
      ? delegate_to
      : delegateTo !== undefined && delegateTo !== null
      ? delegateTo
      : null;

  // Parse delegationQueue from request body
  const rawDelegationQueueInput =
    req.body?.delegationQueue !== undefined
      ? req.body.delegationQueue
      : req.body?.delegation_queue !== undefined
      ? req.body.delegation_queue
      : null;
  
  let delegationQueueDraft = [];
  if (rawDelegationQueueInput !== null && rawDelegationQueueInput !== undefined) {
    if (Array.isArray(rawDelegationQueueInput)) {
      delegationQueueDraft = rawDelegationQueueInput;
    } else if (
      typeof rawDelegationQueueInput === "string" &&
      rawDelegationQueueInput.trim().length > 0
    ) {
      try {
        const parsed = JSON.parse(rawDelegationQueueInput.trim());
        if (Array.isArray(parsed)) {
          delegationQueueDraft = parsed;
        }
      } catch (queueParseError) {
        console.error("[DELEGATION] JSON parse error:", queueParseError.message);
        return res
          .status(400)
          .json({ error: "Invalid delegation queue payload" });
      }
    } else if (typeof rawDelegationQueueInput === "object") {
      delegationQueueDraft = [rawDelegationQueueInput];
    }
  }
  console.log("[DELEGATION] delegationQueueDraft:", JSON.stringify(delegationQueueDraft, null, 2));

  let normalizedQueue = [];

  // Validate statusRemark length (max 2000 characters)
  if (statusRemark && statusRemark.length > 2000) {
    return res
      .status(400)
      .json({ error: "Status remark cannot exceed 2000 characters" });
  }

  if (trimmedDelegationNote && trimmedDelegationNote.length > 2000) {
    return res
      .status(400)
      .json({ error: "Delegation note cannot exceed 2000 characters" });
  }

  try {
    // Check if task exists and get current data
    const currentTask = await Task.getTaskById(taskId);

    if (!currentTask) {
      return res.status(404).json({ error: "Task not found" });
    }

    const statusChangedFlag =
      status && currentTask.status && status !== currentTask.status;
    const normalizedStatus =
      typeof status === "string" ? status.trim() : currentTask.status || null;
    const isDelegationStatus =
      normalizedStatus && normalizedStatus.toLowerCase() === "delegated";
    const previousAssigneeId = currentTask.assigned_to;
    const previousDelegatedBy = currentTask.delegated_by;
    const previousDelegatedTo = currentTask.delegated_to;
    const hadActiveDelegationBeforeUpdate =
      !!(previousDelegatedBy && previousDelegatedTo);

    // Check if user is authorized to edit this task (creator or assigned user)
    const currentUserId = req.user?.userId ?? req.body.currentUserId;
    const normalizedCurrentUserId = currentUserId
      ? String(currentUserId)
      : undefined;
    const hasDirectAccess =
      normalizedCurrentUserId !== undefined &&
      (String(currentTask.assigned_by || currentTask.created_by || "") ===
        normalizedCurrentUserId ||
        String(currentTask.assigned_to || "") === normalizedCurrentUserId);

    const hasScopedAccess =
      permissionGrant && permissionGrant.action === "edit";

    if (!hasDirectAccess && !hasScopedAccess) {
      return res
        .status(403)
        .json({ error: "Not authorized to edit this task" });
    }

    const startDateProvided = start_date !== undefined;
    let normalizedStartDateForUpdate;
    if (startDateProvided) {
      if (start_date === null || start_date === "") {
        normalizedStartDateForUpdate = null;
      } else {
        const sqlDate = normalizeToSqlDate(start_date);
        if (!sqlDate) {
          return res
            .status(400)
            .json({ error: "Invalid start date format. Use YYYY-MM-DD." });
        }
        normalizedStartDateForUpdate = sqlDate;
      }
    }

    const dueDateProvided = due_date !== undefined;
    let normalizedDueDateForUpdate;
    if (dueDateProvided) {
      if (due_date === null) {
        normalizedDueDateForUpdate = null;
      } else {
        const trimmedDueDate =
          typeof due_date === "string" ? due_date.trim() : due_date;
        if (trimmedDueDate === "") {
          normalizedDueDateForUpdate = null;
        } else {
          const sqlDueDate = normalizeToSqlDate(trimmedDueDate);
          if (!sqlDueDate) {
            return res
              .status(400)
              .json({ error: "Invalid due date format. Use YYYY-MM-DD." });
          }
          normalizedDueDateForUpdate = sqlDueDate;
        }
      }
    }

    const existingDueDateSql = normalizeToSqlDate(currentTask.due_date);
    const existingStartDateSql = normalizeToSqlDate(currentTask.start_date);

    const convertAssigneeId = (raw) => {
      if (raw === null || raw === undefined) return null;
      if (typeof currentTask.assigned_to === "number") {
        const numeric = Number(raw);
        return Number.isFinite(numeric) ? numeric : null;
      }
      return String(raw).trim();
    };

    normalizedQueue = Array.isArray(delegationQueueDraft)
      ? delegationQueueDraft
          .map((entry, index) => {
            if (!entry) {
              return null;
            }
            const rawTarget =
              entry.delegate_to ??
              entry.delegateTo ??
              entry.userId ??
              entry.user_id ??
              entry.assigneeId ??
              entry.value ??
              null;
            const delegateId = convertAssigneeId(rawTarget);
            if (delegateId === null || delegateId === undefined) {
              return null;
            }
            const titleValue =
              typeof entry.taskName === "string"
                ? entry.taskName.trim()
                : typeof entry.title === "string"
                ? entry.title.trim()
                : "";
            const descriptionValue =
              typeof entry.description === "string"
                ? entry.description.trim()
                : typeof entry.remark === "string"
                ? entry.remark.trim()
                : "";
            const labelValue =
              typeof entry.delegateLabel === "string"
                ? entry.delegateLabel.trim()
                : null;
            const emailValue =
              typeof entry.delegateEmail === "string"
                ? entry.delegateEmail.trim()
                : null;
            return {
              index,
              delegate_to: delegateId,
              title: titleValue || null,
              description: descriptionValue || null,
              label: labelValue,
              email: emailValue,
            };
          })
          .filter(Boolean)
      : [];

    const requestedAssigneeIds = normalizeAssigneeIdList(assignees)
      .map((id) => convertAssigneeId(id))
      .filter((id) => id !== null && id !== undefined);
    const hasAssigneeOverride = requestedAssigneeIds.length > 0;
    const multipleAssigneesRequested = requestedAssigneeIds.length > 1;
    const incomingAssignedTo =
      assigned_to !== null && assigned_to !== undefined
        ? convertAssigneeId(assigned_to)
        : null;
    const incomingDelegateTo =
      rawDelegateToValue !== null && rawDelegateToValue !== undefined
        ? convertAssigneeId(rawDelegateToValue)
        : null;
    let normalizedAssignedTo = null;
    if (hasAssigneeOverride) {
      normalizedAssignedTo = requestedAssigneeIds[0] ?? null;
    } else if (incomingAssignedTo !== null && incomingAssignedTo !== undefined) {
      normalizedAssignedTo = incomingAssignedTo;
    } else {
      normalizedAssignedTo = currentTask.assigned_to;
    }

    if (isDelegationStatus && multipleAssigneesRequested) {
      return res
        .status(400)
        .json({ error: "Delegation supports only one target assignee" });
    }

    // Check if we have a delegation queue with multiple entries
    const hasDelegationQueue = normalizedQueue.length > 0;

    if (isDelegationStatus && !hasDelegationQueue) {
      // Single delegation (no queue) - require a delegate target
      const delegateTargetId =
        incomingDelegateTo !== null && incomingDelegateTo !== undefined
          ? incomingDelegateTo
          : normalizedAssignedTo;

      if (delegateTargetId === null || delegateTargetId === undefined) {
        return res
          .status(400)
          .json({ error: "Delegation requires a delegate user" });
      }
      normalizedAssignedTo = delegateTargetId;
    } else if (isDelegationStatus && hasDelegationQueue) {
      // Delegation queue mode - keep main task's assignee unchanged
      normalizedAssignedTo = currentTask.assigned_to;
    }

    let targetGroupId =
      currentTask.group_id ||
      (incomingGroupId !== null && incomingGroupId !== undefined
        ? String(incomingGroupId).trim() || null
        : null);

    if (!isDelegationStatus && multipleAssigneesRequested && !targetGroupId) {
      try {
        const baseTitle = String(title || currentTask.title || "Task").trim();
        const groupName = `${baseTitle || "Task"}_group`.slice(0, 95);
        const newGroup = await SGroup.create({
          name: groupName,
          description: `Auto-created group for task "${baseTitle}" (edit)`.slice(
            0,
            255
          ),
          created_by: currentTask.assigned_by || req.user?.userId || null,
        });
        targetGroupId = newGroup.id;
      } catch (groupError) {
        console.error("Failed to create group during task edit:", groupError);
        return res
          .status(500)
          .json({ error: "Failed to prepare group for multi-assignee task" });
      }
    }

    const nextGroupId = multipleAssigneesRequested
      ? targetGroupId
      : hasAssigneeOverride
      ? null
      : currentTask.group_id;

    // Update task in database
    const createdDelegatedTaskRows = [];
    const createdDelegatedTaskIds = [];
    const delegationCreationErrors = [];

    try {
      if (!statusChangedFlag && hasStatusAttachments) {
        statusAttachmentFiles.forEach((file) => {
          if (file?.filename) {
            deleteAttachmentFile(file.filename);
          }
        });
        return res.status(400).json({
          error:
            "Attachments can only be added when updating the task status.",
        });
      }

      const delegationActorId =
        normalizedCurrentUserId ||
        previousDelegatedBy ||
        previousAssigneeId ||
        currentTask.assigned_by ||
        currentTask.created_by ||
        null;

      const updatePayload = {
        title,
        description,
        status,
        priority,
        assigned_to:
          normalizedAssignedTo !== null && normalizedAssignedTo !== undefined
            ? normalizedAssignedTo
            : currentTask.assigned_to,
        department_id,
        kpi,
        project_id,
        statusRemark,
        group_id: nextGroupId,
      };

      const hadActiveDelegation = hadActiveDelegationBeforeUpdate;
      let delegatedTimestampSql = null;
      let delegatedTimestampLiteral = null;

      if (isDelegationStatus && !hasDelegationQueue) {
        // Single delegation - update main task with delegation info
        const now = new Date();
        delegatedTimestampSql = toSqlDateTime(now);
        delegatedTimestampLiteral = toSqlDateTimeLiteral(now);
        if (!delegatedTimestampSql) {
          const fallbackNow = new Date();
          delegatedTimestampSql = toSqlDateTime(fallbackNow);
          delegatedTimestampLiteral = toSqlDateTimeLiteral(fallbackNow);
        }
        if (!delegatedTimestampLiteral && delegatedTimestampSql) {
          delegatedTimestampLiteral = sequelize.literal(
            `CAST('${delegatedTimestampSql}' AS datetime2(3))`
          );
        }
        if (!delegatedTimestampLiteral) {
          delegatedTimestampLiteral = sequelize.literal("SYSUTCDATETIME()");
        }
        updatePayload.delegated_by =
          normalizedCurrentUserId ||
          currentTask.delegated_by ||
          currentTask.assigned_to ||
          currentTask.assigned_by ||
          null;
        updatePayload.delegated_to = normalizedAssignedTo;
        updatePayload.delegated_at = delegatedTimestampLiteral;
        updatePayload.delegation_note =
          trimmedDelegationNote !== null
            ? trimmedDelegationNote
            : currentTask.delegation_note || null;
        delegationActivatedAt = delegatedTimestampSql;
        delegationActivatedLiteral = delegatedTimestampLiteral;
      } else if (isDelegationStatus && hasDelegationQueue) {
        // Delegation queue mode - don't update main task's delegation fields
        // Child tasks will be created for each queue entry
        // Main task keeps its current assignment
      } else if (
        hadActiveDelegation &&
        (!normalizedAssignedTo ||
          String(normalizedAssignedTo) !==
            String(currentTask.delegated_to || "") ||
          (normalizedStatus &&
            normalizedStatus.toLowerCase() !== "delegated"))
      ) {
        updatePayload.delegated_by = null;
        updatePayload.delegated_to = null;
        updatePayload.delegated_at = null;
        updatePayload.delegation_note = null;
      }

      if (dueDateProvided) {
        updatePayload.due_date = toSqlDateOnly(normalizedDueDateForUpdate);
      }

      if (startDateProvided) {
        updatePayload.start_date = toSqlDateOnly(normalizedStartDateForUpdate);
      }

      const hadExistingFile = !!currentTask.file_attachment;
      const shouldRemoveExistingFile =
        (newFileName || removeAttachment) && hadExistingFile;

      if (newFileName) {
        updatePayload.file_attachment = newFileName;
      } else if (removeAttachment) {
        updatePayload.file_attachment = null;
      }

      await Task.updateTask(taskId, updatePayload);

      if (isDelegationStatus && !hasDelegationQueue) {
        // Single delegation mode - create delegation record for main task
        if (!delegatedTimestampSql) {
          const stampNow = new Date();
          delegatedTimestampSql = toSqlDateTime(stampNow);
          delegatedTimestampLiteral = toSqlDateTimeLiteral(stampNow);
          if (!delegatedTimestampLiteral && delegatedTimestampSql) {
            delegatedTimestampLiteral = sequelize.literal(
              `CAST('${delegatedTimestampSql}' AS datetime2(3))`
            );
          }
          if (!delegatedTimestampLiteral) {
            delegatedTimestampLiteral = sequelize.literal("SYSUTCDATETIME()");
          }
          delegationActivatedAt = delegatedTimestampSql;
          delegationActivatedLiteral = delegatedTimestampLiteral;
        }

        if (hadActiveDelegation) {
          delegationReleaseTimestamp = delegatedTimestampSql;
          const releaseLiteral =
            delegatedTimestampLiteral ||
            sequelize.literal("SYSUTCDATETIME()");
          await STaskDelegation.update(
            { released_at: releaseLiteral },
            { where: { task_id: taskId, released_at: null } }
          );
        }

        delegationRecord = await STaskDelegation.create({
          task_id: taskId,
          delegated_by: delegationActorId,
          delegated_to: normalizedAssignedTo,
          remark:
            trimmedDelegationNote !== null
              ? trimmedDelegationNote
              : currentTask.delegation_note || null,
          activated_at:
            delegationActivatedLiteral || sequelize.literal("SYSUTCDATETIME()"),
          created_at: sequelize.literal("SYSUTCDATETIME()"),
        });
      } else if (hadActiveDelegation) {
        const releaseNow = new Date();
        delegationReleaseTimestamp = toSqlDateTime(releaseNow);
        const releaseLiteral =
          toSqlDateTimeLiteral(releaseNow) ||
          sequelize.literal("SYSUTCDATETIME()");
        await STaskDelegation.update(
          { released_at: releaseLiteral },
          { where: { task_id: taskId, released_at: null } }
        );
      }

      if (shouldRemoveExistingFile) {
        await cleanupAttachmentIfOrphaned(currentTask.file_attachment, taskId);
      }

      if (statusChangedFlag) {
        const actionActorId =
          req.user?.userId ??
          normalizedCurrentUserId ??
          currentTask.assigned_by ??
          currentTask.created_by ??
          currentTask.assigned_to ??
          null;

        statusActionRecord = await STaskAction.create({
          task_id: taskId,
          user_id: actionActorId,
          action: status,
          remarks: hasStatusRemarkText ? trimmedStatusRemark : null,
        });

        if (hasStatusAttachments) {
          try {
            await STaskActionAttachment.bulkCreate(
              statusAttachmentFiles.map((file) => ({
                task_action_id: statusActionRecord.id,
                file_name: file.filename,
                original_name: file.originalname || null,
                mime_type: file.mimetype || null,
                file_size: file.size || null,
              }))
            );
          } catch (attachmentErr) {
            await statusActionRecord
              .destroy({ force: true })
              .catch(() => {});
            statusAttachmentFiles.forEach((file) => {
              if (file?.filename) {
                deleteAttachmentFile(file.filename);
              }
            });
            throw attachmentErr;
          }
        }
      }

      if (isDelegationStatus && normalizedQueue.length > 0) {
        const baseDueDate = dueDateProvided
          ? normalizedDueDateForUpdate
          : existingDueDateSql;
        const baseStartDate = startDateProvided
          ? normalizedStartDateForUpdate
          : existingStartDateSql;
        const parentTitleForChildren =
          typeof title === "string" && title.trim()
            ? title.trim()
            : currentTask.title || "Task";
        const parentDescriptionForChildren =
          typeof description === "string" && description.trim()
            ? description
            : currentTask.description || "";
        const childAssignedById =
          delegationActorId ||
          normalizedCurrentUserId ||
          currentTask.assigned_to ||
          currentTask.assigned_by ||
          currentTask.created_by ||
          req.user?.userId ||
          null;

        if (!childAssignedById) {
          throw new Error("Unable to resolve delegator for delegated tasks");
        }

        let actorUserRecord = null;
        let actorNameForChildren =
          (req.user &&
            `${req.user.first_name || req.user.FirstName || ""} ${
              req.user.last_name || req.user.LastName || ""
            }`.trim()) ||
          null;

        if ((!actorNameForChildren || actorNameForChildren.length === 0) && childAssignedById) {
          actorUserRecord = await findUserById(childAssignedById);
          actorNameForChildren = buildUserDisplayName(actorUserRecord) || null;
        }

        if (!actorUserRecord && childAssignedById) {
          try {
            actorUserRecord = actorUserRecord || (await findUserById(childAssignedById));
          } catch (actorLookupErr) {
            console.warn(
              "Failed to resolve delegator record for child tasks:",
              actorLookupErr.message
            );
          }
        }

        for (const entry of normalizedQueue) {
          try {
            const delegateId = entry?.delegate_to;
            if (delegateId === null || delegateId === undefined) {
              throw new Error("Delegation entry is missing delegate user");
            }

            const delegateUser = await findUserById(delegateId);
            if (!delegateUser) {
              throw new Error(`Delegate user not found (${delegateId})`);
            }

            const childTitle =
              typeof entry.title === "string" && entry.title.trim()
                ? entry.title.trim()
                : parentTitleForChildren;

            const descriptionSegments = [];
            if (typeof entry.description === "string" && entry.description.trim()) {
              descriptionSegments.push(entry.description.trim());
            } else if (parentDescriptionForChildren) {
              descriptionSegments.push(parentDescriptionForChildren);
            }

            const contextLines = [];
            if (parentTitleForChildren) {
              contextLines.push(
                `Delegated from "${parentTitleForChildren}" (${taskId}).`
              );
            } else {
              contextLines.push(`Delegated from task ${taskId}.`);
            }
            if (actorNameForChildren) {
              contextLines.push(`Delegated by ${actorNameForChildren}.`);
            }
            if (trimmedDelegationNote) {
              contextLines.push(`Delegation note: ${trimmedDelegationNote}`);
            }
            if (contextLines.length > 0) {
              descriptionSegments.push(contextLines.join(" "));
            }

            const childDescription = descriptionSegments
              .filter((segment) =>
                typeof segment === "string" && segment.trim().length > 0
              )
              .join("\n\n");

            const childTaskData = {
              title: childTitle,
              description: childDescription || null,
              status: "Pending",
              due_date: toSqlDateOnly(baseDueDate),
              start_date: toSqlDateOnly(baseStartDate),
              assigned_by: childAssignedById,
              assigned_to: delegateId,
              department_id:
                department_id !== undefined
                  ? department_id
                  : currentTask.department_id,
              kpi: kpi !== undefined ? kpi : currentTask.kpi,
              priority: priority !== undefined ? priority : currentTask.priority,
              project_id:
                project_id !== undefined ? project_id : currentTask.project_id,
              file_attachment: null,
              group_id: null,
              delegation_parent_id: taskId,
            };

            const childTaskId = await Task.create(childTaskData);
            const childTaskRowRaw = await Task.getTaskById(childTaskId);
            const childTaskRow =
              childTaskRowRaw && typeof childTaskRowRaw.toJSON === "function"
                ? childTaskRowRaw.toJSON()
                : childTaskRowRaw;

            createdDelegatedTaskRows.push({
              id: childTaskRow.id,
              title: childTaskRow.title,
              status: childTaskRow.status,
              assigned_to: childTaskRow.assigned_to,
              assigned_by: childTaskRow.assigned_by,
              due_date: childTaskRow.due_date,
              start_date: childTaskRow.start_date,
              delegation_parent_id: childTaskRow.delegation_parent_id || taskId,
              queueIndex: entry?.index ?? null,
              delegateName: buildUserDisplayName(delegateUser),
              delegateEmail: delegateUser.email || null,
            });
            if (childTaskRow?.id) {
              createdDelegatedTaskIds.push(childTaskRow.id);
            }

            if (delegateUser.email) {
              try {
                const startDateDisplay = formatDateForDisplay(
                  childTaskRow.start_date || baseStartDate
                );
                const assignedDateDisplay = childTaskRow.created_at
                  ? new Date(childTaskRow.created_at).toLocaleDateString()
                  : new Date().toLocaleDateString();

                const mailDetails = {
                  taskName: childTaskRow.title,
                  targetDate: childTaskRow.due_date
                    ? new Date(childTaskRow.due_date).toLocaleDateString()
                    : "-",
                  assignedBy: actorNameForChildren || "Task Delegation",
                  assignedDate: assignedDateDisplay,
                  employeeName: buildUserDisplayName(delegateUser) || "",
                  taskSummary: childDescription || "",
                  priority: childTaskRow.priority || null,
                  startDate: startDateDisplay,
                  isGroupAssignment: false,
                };

                const fromContextName =
                  (actorUserRecord && buildUserDisplayName(actorUserRecord)) ||
                  actorNameForChildren ||
                  undefined;
                const fromContextEmail =
                  actorUserRecord?.email ||
                  req.user?.email ||
                  req.user?.Email ||
                  undefined;

                const mailOptions =
                  fromContextName || fromContextEmail
                    ? {
                        fromName: fromContextName,
                        fromEmail: fromContextEmail,
                      }
                    : undefined;

                await sendTaskAssignmentEmail(
                  delegateUser.email,
                  mailDetails,
                  mailOptions
                );
              } catch (emailErr) {
                console.error(
                  "Failed to send delegated task email:",
                  emailErr.message
                );
              }
            }

            await Notifications.create({
              userId: delegateUser.id,
              type: "task_assigned",
              title: "New task delegated to you",
              message: childTaskRow.title
                ? `"${childTaskRow.title}" has been assigned to you.`
                : "A new delegated task has been assigned to you.",
              meta: {
                taskId: childTaskRow.id,
                parentTaskId: taskId,
                queueIndex: entry?.index ?? null,
                delegatorId: childAssignedById,
                delegatorName: actorNameForChildren,
              },
            });

            if (childTaskRow?.project_id) {
              try {
                await ProjectMember.findOrCreate({
                  where: {
                    project_id: String(childTaskRow.project_id),
                    user_id: String(delegateUser.id),
                  },
                });
              } catch (projectMemberErr) {
                console.warn(
                  "Failed to bind delegate to project:",
                  projectMemberErr.message
                );
              }
            }

            GoogleService.syncTaskToGoogle(
              childTaskRow.id,
              childTaskRow,
              delegateUser.id
            )
              .then(async (syncResults) => {
                try {
                  if (syncResults?.success) {
                    await Task.updateGoogleSyncStatus(
                      childTaskRow.id,
                      true,
                      syncResults.googleTaskId,
                      syncResults.googleEventId
                    );
                  }
                } catch (googleStatusErr) {
                  console.error(
                    "Delegated child task Google sync status update failed:",
                    googleStatusErr.message
                  );
                }
              })
              .catch((googleSyncErr) => {
                if (process.env.NODE_ENV !== "production") {
                  console.error(
                    "Delegated child task Google sync failed:",
                    googleSyncErr.message
                  );
                }
              });
          } catch (delegatedTaskErr) {
            delegationCreationErrors.push({
              index: entry?.index ?? null,
              delegate_to: entry?.delegate_to ?? null,
              message:
                delegatedTaskErr?.message ||
                "Delegated task creation failed",
            });
            console.error(
              "Delegated task creation error:",
              delegatedTaskErr.message || delegatedTaskErr
            );
          }
        }
      }

      if (hasAssigneeOverride) {
        const existingStartDateSql = normalizeToSqlDate(currentTask.start_date);
        if (!isDelegationStatus && multipleAssigneesRequested && nextGroupId) {
          const sharedUpdatePayload = {
            title: title !== undefined ? title : currentTask.title,
            description:
              description !== undefined ? description : currentTask.description,
            priority: priority !== undefined ? priority : currentTask.priority,
            due_date: toSqlDateOnly(
              dueDateProvided
                ? normalizedDueDateForUpdate
                : existingDueDateSql
            ),
            start_date: startDateProvided
              ? toSqlDateOnly(normalizedStartDateForUpdate)
              : toSqlDateOnly(existingStartDateSql),
            project_id:
              project_id !== undefined ? project_id : currentTask.project_id,
            department_id:
              department_id !== undefined
                ? department_id
                : currentTask.department_id,
            kpi: kpi !== undefined ? kpi : currentTask.kpi,
            file_attachment:
              updatePayload.file_attachment !== undefined
                ? updatePayload.file_attachment
                : currentTask.file_attachment,
          };

          await syncGroupAssignments({
            taskId,
            groupId: nextGroupId,
            assigneeIds: requestedAssigneeIds,
            sharedUpdate: sharedUpdatePayload,
            statusForNew: status || currentTask.status || "Pending",
            assignedBy:
              currentTask.assigned_by ||
              currentTask.created_by ||
              req.user?.userId ||
              null,
          });
        } else if (!multipleAssigneesRequested && currentTask.group_id) {
          const siblings = await STask.findAll({
            where: {
              group_id: currentTask.group_id,
              id: { [Op.ne]: taskId },
            },
          });

          for (const sibling of siblings) {
            const siblingAttachment = sibling.file_attachment;
            await Task.deleteTask(sibling.id);
            if (siblingAttachment) {
              await cleanupAttachmentIfOrphaned(siblingAttachment);
            }
          }

          try {
            const existingGroup = await SGroup.findByPk(currentTask.group_id);
            if (existingGroup) {
              await existingGroup.setMembers([]);
            }
          } catch (groupCleanupError) {
            console.warn(
              "Failed to clean up group members after converting to single:",
              groupCleanupError.message
            );
          }
        }
      }
    } catch (updateError) {
      if (statusActionRecord) {
        try {
          await statusActionRecord.destroy({ force: true });
        } catch {}
      }
      if (delegationRecord) {
        try {
          await delegationRecord.destroy({ force: true });
        } catch {}
      }
      if (delegationReleaseTimestamp) {
        try {
          await STaskDelegation.update(
            { released_at: null },
            {
              where: {
                task_id: taskId,
                released_at: delegationReleaseTimestamp,
              },
            }
          );
        } catch {}
      }
      if (hasStatusAttachments) {
        statusAttachmentFiles.forEach((file) => {
          if (file?.filename) {
            deleteAttachmentFile(file.filename);
          }
        });
      }
      if (createdDelegatedTaskIds.length > 0) {
        for (const createdId of createdDelegatedTaskIds) {
          try {
            await Task.deleteTask(createdId);
          } catch (cleanupErr) {
            console.warn(
              "Failed to rollback delegated child task",
              createdId,
              cleanupErr?.message
            );
          }
        }
      }
      console.error("Error updating task in database:", updateError);
      return res
        .status(500)
        .json({ error: "Failed to update task in database" });
    }

    // Get updated task data
    const updatedTask = await Task.getTaskById(taskId);
    if (updatedTask && newFileName && newFileOriginalName) {
      updatedTask.setDataValue("attachmentOriginalName", newFileOriginalName);
    }

    const normalizedUpdatedTask = updatedTask
      ? typeof updatedTask.toJSON === "function"
        ? updatedTask.toJSON()
        : updatedTask
      : {};

    // Sync to Google if task is assigned to someone with Google integration

    if (updatedTask.assigned_to) {
      try {
        const googleTokens = await SUser.getGoogleTokens(
          updatedTask.assigned_to
        );

        if (!googleTokens || !googleTokens.google_access_token) {
          await Task.updateGoogleSyncStatus(taskId, false, null, null);
          if (process.env.NODE_ENV !== "production") {
            console.info(
              `Skipping Google sync for task ${taskId}: user ${updatedTask.assigned_to} not connected to Google`
            );
          }
        } else {
          let newGoogleTaskId = updatedTask.google_task_id;
          let newGoogleEventId = updatedTask.google_event_id;

          if (updatedTask.google_task_id) {
            try {
              await GoogleService.deleteGoogleTask(
                updatedTask.assigned_to,
                updatedTask.google_task_id
              );
            } catch (deleteError) {
              if (deleteError.status !== 404) {
                console.error(
                  "Error deleting Google task:",
                  deleteError.message
                );
              }
            }
          }

          newGoogleTaskId = await GoogleService.createGoogleTask(
            updatedTask.assigned_to,
            updatedTask
          );

          if (updatedTask.google_event_id) {
            try {
              await GoogleService.deleteGoogleCalendarEvent(
                updatedTask.assigned_to,
                updatedTask.google_event_id
              );
            } catch (deleteError) {
              if (deleteError.status !== 404) {
                console.error(
                  "Error deleting Google Calendar event:",
                  deleteError.message
                );
              }
            }
          }

          newGoogleEventId = await GoogleService.createGoogleCalendarEvent(
            updatedTask.assigned_to,
            updatedTask
          );

          await Task.updateGoogleSyncStatus(
            taskId,
            true,
            newGoogleTaskId,
            newGoogleEventId
          );
        }
      } catch (error) {
        if (process.env.NODE_ENV !== "production") {
          console.error("Error updating Google services:", error);
        }
        // Don't fail the request if Google sync fails
      }
    }

    // Create server-side notifications
    try {
      const actorName =
        (req.user &&
          `${req.user.first_name || req.user.FirstName || ""} ${
            req.user.last_name || req.user.LastName || ""
          }`.trim()) ||
        undefined;
      const statusChanged = statusChangedFlag;
      // Notify assignee about generic update (only when status did not change)
      if (normalizedUpdatedTask.assigned_to && !statusChanged) {
        try {
          await Notifications.create({
            userId: normalizedUpdatedTask.assigned_to,
            type: "task_updated",
            title: "Task updated",
            message: normalizedUpdatedTask.title
              ? `"${normalizedUpdatedTask.title}" has been updated.`
              : "Task has been updated.",
            meta: {
              taskId: normalizedUpdatedTask.id,
              taskTitle: normalizedUpdatedTask.title,
              actorName,
            },
          });
        } catch (e) {
          console.error(
            "Notification create (task_updated) failed:",
            e?.message
          );
        }
      }
      // Status change -> notify creator (assigner) with tailored message
      if (statusChanged && (currentTask.assigned_by || currentTask.created_by)) {
        const remarkSuffix =
          (status === "Hold" || status === "Revalidate") && statusRemark
            ? ` Remark: ${statusRemark}`
            : "";
        try {
          await Notifications.create({
            userId: currentTask.assigned_by || currentTask.created_by,
            type: "task_status_changed",
            title: "Status updated",
            message: `${
              actorName || "User"
            } has updated the task status to ${status} for ${
              normalizedUpdatedTask.title
                ? '"' + normalizedUpdatedTask.title + '"'
                : "a task"
            } given by you.${remarkSuffix}`,
            meta: {
              taskId: normalizedUpdatedTask.id,
              previousStatus: currentTask.status,
              newStatus: status,
              actorId: req.user?.userId,
              taskTitle: normalizedUpdatedTask.title,
              actorName,
              statusRemark,
            },
          });
        } catch (e) {
          console.error(
            "Notification create (task_status_changed) failed:",
            e?.message
          );
        }
      }
      // Reassignment -> notify new assignee
      if (
        assigned_to &&
        String(currentTask.assigned_to || "") !== String(assigned_to)
      ) {
        try {
          await Notifications.create({
            userId: assigned_to,
            type: "task_assigned",
            title: "Task reassigned",
            message: normalizedUpdatedTask.title
              ? `"${normalizedUpdatedTask.title}" has been assigned to you.`
              : "Task has been reassigned to you.",
            meta: {
              taskId: normalizedUpdatedTask.id,
              previousAssigneeId: currentTask.assigned_to,
              newAssigneeId: assigned_to,
              taskTitle: normalizedUpdatedTask.title,
              assignerName: actorName,
            },
          });
        } catch (e) {
          console.error(
            "Notification create (task_assigned - reassignment) failed:",
            e?.message
          );
        }
      }

      const delegationActive =
        isDelegationStatus &&
        normalizedUpdatedTask.delegated_by &&
        normalizedUpdatedTask.delegated_to;
      const delegationEnded =
        !isDelegationStatus && hadActiveDelegationBeforeUpdate;

      if (delegationActive) {
        const delegateeId = normalizedUpdatedTask.delegated_to;
        const delegationNoteMessage = normalizedUpdatedTask.delegation_note
          ? ` Note: ${normalizedUpdatedTask.delegation_note}`
          : "";
        try {
          await Notifications.create({
            userId: delegateeId,
            type: "task_delegated_to_you",
            title: "Task delegated",
            message: normalizedUpdatedTask.title
              ? `${normalizedUpdatedTask.title} has been delegated to you.${delegationNoteMessage}`
              : `A task has been delegated to you.${delegationNoteMessage}`,
            meta: {
              taskId: normalizedUpdatedTask.id,
              taskTitle: normalizedUpdatedTask.title,
              delegatorId: normalizedUpdatedTask.delegated_by,
              delegationNote: normalizedUpdatedTask.delegation_note,
              actorName,
            },
          });
        } catch (e) {
          console.error(
            "Notification create (task_delegated_to_you) failed:",
            e?.message
          );
        }

        if (
          previousDelegatedTo &&
          String(previousDelegatedTo) !== String(delegateeId)
        ) {
          try {
            await Notifications.create({
              userId: previousDelegatedTo,
              type: "task_delegation_released",
              title: "Delegation released",
              message: normalizedUpdatedTask.title
                ? `${normalizedUpdatedTask.title} is no longer delegated to you.`
                : "A task is no longer delegated to you.",
              meta: {
                taskId: normalizedUpdatedTask.id,
                taskTitle: normalizedUpdatedTask.title,
                previousDelegatedTo,
              },
            });
          } catch (e) {
            console.error(
              "Notification create (task_delegation_released) failed:",
              e?.message
            );
          }
        }
      } else if (delegationEnded && previousDelegatedTo) {
        try {
          await Notifications.create({
            userId: previousDelegatedTo,
            type: "task_delegation_released",
            title: "Delegation released",
            message: normalizedUpdatedTask.title
              ? `${normalizedUpdatedTask.title} is no longer delegated to you.`
              : "A task is no longer delegated to you.",
            meta: {
              taskId: normalizedUpdatedTask.id,
              taskTitle: normalizedUpdatedTask.title,
              previousDelegatedTo,
            },
          });
        } catch (e) {
          console.error(
            "Notification create (task_delegation_released) failed:",
            e?.message
          );
        }
      }
    } catch {}

    res.json({
      message: "Task updated successfully",
      task: normalizedUpdatedTask,
    });
  } catch (err) {
    console.error("Error updating task:", err);
    res.status(500).json({ error: "Database error: " + err.message });
  }
};

const deleteTask = async (req, res) => {
  const taskId = req.params.taskId;
  const permissionGrant = req.taskPermissionGrant;

  try {
    // Check if task exists and get current data
    const currentTask = await Task.getTaskById(taskId);
    if (!currentTask) {
      return res.status(404).json({ error: "Task not found" });
    }

    // Check if user is authorized to delete this task (creator only)
    const currentUserId = req.user?.userId ?? req.body.currentUserId;
    const normalizedCurrentUserId = currentUserId
      ? String(currentUserId)
      : undefined;
    const hasScopedAccess =
      permissionGrant && permissionGrant.action === "delete";

    if (
      !hasScopedAccess &&
      String(currentTask.assigned_by || currentTask.created_by || "") !==
        normalizedCurrentUserId
    ) {
      return res
        .status(403)
        .json({ error: "Not authorized to delete this task" });
    }

    // Delete from Google services first
    if (currentTask.synced_to_google && currentTask.assigned_to) {
      try {
        // Delete Google task
        if (currentTask.google_task_id) {
          try {
            await GoogleService.deleteGoogleTask(
              currentTask.assigned_to,
              currentTask.google_task_id
            );
          } catch (googleTaskError) {
            // Only log if it's not a 404/410 (already deleted) error
            if (
              googleTaskError.status !== 404 &&
              googleTaskError.status !== 410
            ) {
              console.warn(
                "Failed to delete Google task:",
                googleTaskError.message
              );
            }
          }
        }

        // Delete Google Calendar event
        if (currentTask.google_event_id) {
          try {
            await GoogleService.deleteGoogleCalendarEvent(
              currentTask.assigned_to,
              currentTask.google_event_id
            );
          } catch (googleEventError) {
            // Only log if it's not a 404/410 (already deleted) error
            if (
              googleEventError.status !== 404 &&
              googleEventError.status !== 410
            ) {
              console.warn(
                "Failed to delete Google Calendar event:",
                googleEventError.message
              );
            }
          }
        }
      } catch (error) {
        console.warn("Error during Google services cleanup:", error.message);
        // Continue with database deletion even if Google sync fails
      }
    }

    // Delete task from database
    await Task.deleteTask(taskId);

    // Delete local attachment if present and no other tasks reference it
    await cleanupAttachmentIfOrphaned(currentTask.file_attachment);

    // Notify assignee about deletion
    try {
      if (currentTask.assigned_to) {
        const actorName =
          (req.user &&
            `${req.user.first_name || req.user.FirstName || ""} ${
              req.user.last_name || req.user.LastName || ""
            }`.trim()) ||
          undefined;
        await Notifications.create({
          userId: currentTask.assigned_to,
          type: "task_deleted",
          title: "Task deleted",
          message: currentTask.title
            ? `"${currentTask.title}" has been deleted.`
            : "A task has been deleted.",
          meta: {
            taskId: currentTask.id,
            taskTitle: currentTask.title,
            actorName,
          },
        });
      }
    } catch (e) {
      console.error("Notification create (task_deleted) failed:", e?.message);
    }

    res.json({ message: "Task deleted successfully" });
  } catch (err) {
    console.error("Error deleting task:", err);
    res.status(500).json({ error: "Database error" });
  }
};

const bulkUploadTasks = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    // Read the Excel file
    const workbook = XLSX.readFile(req.file.path);
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

    if (jsonData.length < 2) {
      return res.status(400).json({
        message: "File must contain at least a header row and one data row",
      });
    }

    const headers = jsonData[0];
    const dataRows = jsonData.slice(1);
    const createdTasks = [];
    const errors = [];

    // Pre-validate all employees for better performance
    const employeeValidation = {};
    let emailHeaderIndex = headers.findIndex((h) =>
      String(h || "")
        .toLowerCase()
        .includes("email")
    );
    if (emailHeaderIndex === -1) {
      emailHeaderIndex = headers.findIndex((h) =>
        String(h || "")
          .toLowerCase()
          .includes("assigned")
      );
    }

    const uniqueEmailSet = new Set();
    dataRows.forEach((row) => {
      let primaryValue = null;
      if (emailHeaderIndex >= 0) {
        primaryValue = row[emailHeaderIndex];
      }

      if (!primaryValue) {
        const fallback = row.find(
          (value) => typeof value === "string" && value.includes("@")
        );
        primaryValue = fallback;
      }

      splitAssignedValues(primaryValue).forEach((segment) => {
        const normalized = normalizeEmailValue(segment);
        if (normalized && normalized.includes("@")) {
          uniqueEmailSet.add(normalized);
        }
      });
    });

    const uniqueEmails = [...uniqueEmailSet];
    // Batch validate all unique emails for better performance
    const emailPromises = uniqueEmails.map(async (normalizedEmail) => {
      if (normalizedEmail && normalizedEmail.includes("@")) {
        const employee = await findUserByEmail(normalizedEmail);

        // Fallback: try name lookup if email fails
        if (!employee) {
          const emailUsername = normalizedEmail.split("@")[0];
          const nameParts = emailUsername.split(".");
          if (nameParts.length >= 2) {
            const firstName = nameParts[0];
            const lastName = nameParts.slice(1).join(" ");
            const fullName = `${firstName} ${lastName}`;
            return {
              email: normalizedEmail,
              employee: await findUserByName(fullName),
            };
          }
        }
        return { email: normalizedEmail, employee };
      }
      return { email: normalizedEmail, employee: null };
    });

    const emailResults = await Promise.all(emailPromises);
    emailResults.forEach(({ email, employee }) => {
      employeeValidation[email] = employee;
    });

    // Get current user ID from cookies
    const token = req.cookies.token;
    if (!token) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    let decoded = {};
    try {
      decoded = decodeToken(token) || {};
    } catch (e) {
      if (process.env.NODE_ENV !== "production") {
        console.warn("[BulkUpload] Failed to decode token", e.message);
      }
    }

    const authUser = req.user || {};
    const assigned_by =
      authUser.userId ??
      authUser.id ??
      decoded.userId ??
      decoded.id ??
      decoded.user?.userId ??
      decoded.user?.id ??
      null;

    if (!assigned_by) {
      console.warn("[BulkUpload] Missing assigned_by", {
        decodedKeys: Object.keys(decoded || {}),
        authUserKeys: Object.keys(authUser || {}),
      });
      return res.status(401).json({
        message:
          "Unable to determine the uploader. Please re-login and try again.",
      });
    }

    const uploaderUser = await findUserById(assigned_by);
    const uploaderEmailNormalized = normalizeEmailValue(uploaderUser?.email);

    // Process each row
    for (let i = 0; i < dataRows.length; i++) {
      const row = dataRows[i];

      // Skip empty rows
      if (!row || row.every((cell) => !cell || cell.toString().trim() === "")) {
        continue;
      }

      const taskData = {
        assigned_to_list: [],
      };

      // Map headers to task fields (support email-based assignee)
      headers.forEach((header, colIndex) => {
        let value = row[colIndex] || "";
        const headerKey = normalizeHeaderKey(header);

        switch (headerKey) {
          case "title":
          case "task_name":
          case "taskname":
            taskData.title = value;
            break;
          case "description":
          case "desc":
            taskData.description = value;
            break;
          case "assigned_email":
          case "assignee_email":
          case "assigned_to":
          case "assigned_to_emails":
          case "assignedto":
          case "assigned_to_email":
          case "assigned_to_emails_comma_separated":
          case "employee":
          case "employee_name":
            taskData.assigned_to_raw = value;
            taskData.assigned_to_list = splitAssignedValues(value);
            break;
          case "target_date":
          case "targetdate":
          case "targetdate":
          case "target_completion_date":
          case "target_date_dd_mm_yyyy":
          case "due_date":
          case "duedate":
            const normalized = normalizeDateInput(value);
            taskData.due_date = normalized;
            taskData.due_date_display = formatISOToDDMMYYYY(normalized);
            break;
          case "start_date":
          case "startdate":
          case "start_date_dd_mm_yyyy":
            const normalizedStart = normalizeDateInput(value);
            taskData.start_date = normalizedStart;
            taskData.start_date_display = formatISOToDDMMYYYY(normalizedStart);
            break;
          case "task_type":
          case "tasktype":
          case "type":
          case "priority":
            taskData.task_type = value;
            taskData.priority = value;
            break;
          case "project":
            taskData.project = value;
            break;
          case "department":
          case "department_id":
            taskData.department = value;
            break;
          case "status":
            taskData.status = value || "Pending";
            break;
          case "kpi":
            taskData.kpi = value;
            break;
        }
      });
      const rowDescriptor = {
        row: i + 2,
        title: taskData.title,
        assigned_to: Array.isArray(taskData.assigned_to_list)
          ? taskData.assigned_to_list.join(", ")
          : taskData.assigned_to_raw,
        due_date: taskData.due_date_display || taskData.due_date,
        start_date: taskData.start_date_display || taskData.start_date,
      };

      // Validate required fields
      if (
        !taskData.title ||
        !taskData.assigned_to_list ||
        taskData.assigned_to_list.length === 0 ||
        !taskData.due_date
      ) {
        const message = `Row ${
          i + 2
        }: Missing required fields (Title, Assigned To, or Due Date)`;
        errors.push(message);
        continue;
      }

      try {
        const assigneeSegments = taskData.assigned_to_list || [];
        const rowErrors = [];
        const resolvedAssignees = [];

        for (const segment of assigneeSegments) {
          if (!segment) {
            continue;
          }

          let employee = null;

          if (segment.includes("@")) {
            const normalizedAssignee = normalizeEmailValue(segment);
            if (normalizedAssignee) {
              if (
                Object.prototype.hasOwnProperty.call(
                  employeeValidation,
                  normalizedAssignee
                )
              ) {
                employee = employeeValidation[normalizedAssignee];
              } else {
                employee = await findUserByEmail(normalizedAssignee);
                employeeValidation[normalizedAssignee] = employee;
              }
            }
          }

          if (!employee) {
            employee = await findUserByName(segment);
          }

          if (
            !employee &&
            uploaderUser &&
            uploaderEmailNormalized &&
            normalizeEmailValue(segment) === uploaderEmailNormalized
          ) {
            employee = uploaderUser;
          }

          if (!employee) {
            rowErrors.push(
              `Row ${i + 2}: Assignee "${segment}" not found`
            );
            continue;
          }

          if (resolvedAssignees.some((item) => item.employee.id === employee.id)) {
            continue;
          }

          resolvedAssignees.push({ employee, raw: segment });
        }

        if (rowErrors.length > 0) {
          errors.push(...rowErrors);
        }

        if (resolvedAssignees.length === 0) {
          if (rowErrors.length === 0) {
            errors.push(
              `Row ${i + 2}: No valid assignees found. Please provide at least one valid email or employee name.`
            );
          }
          continue;
        }
        // Find department by name if provided
        let department_id = null;
        if (taskData.department) {
          const department = await findDepartmentByName(taskData.department);
          department_id = department ? department.id : null;
        }

        // Find project by name if provided
        let project_id = null;
        if (taskData.project) {
          const project = await SProject.findOne({
            where: { name: taskData.project },
          });
          project_id = project ? project.id : null;
        }

        // Parse and validate due date
        let dueDate;
        try {
          dueDate = new Date(taskData.due_date);
          if (isNaN(dueDate.getTime())) {
            throw new Error("Invalid date format");
          }
        } catch (dateError) {
          const message = `Row ${i + 2}: Invalid date format for due_date: "${
            taskData.due_date
          }"`;
          errors.push(message);
          continue;
        }

        let startDateValue = null;
        if (taskData.start_date) {
          const normalizedStart = normalizeToSqlDate(taskData.start_date);
          if (!normalizedStart) {
            const message = `Row ${i + 2}: Invalid date format for start_date: "${
              taskData.start_date
            }"`;
            errors.push(message);
            continue;
          }
          startDateValue = normalizedStart;
        }

        const priorityValue = taskData.priority || taskData.task_type || "";

        let groupIdForRow = null;
        if (resolvedAssignees.length > 1) {
          try {
            const baseName = String(taskData.title || "Bulk Task")
              .trim()
              .replace(/\s+/g, " ");
            const suffix = `${Date.now()}_${i + 2}`;
            const combined = `${baseName || "Bulk Task"}_${suffix}`;
            const groupName = combined.slice(0, 95);

            const newGroup = await SGroup.create({
              name: groupName,
              description: `Auto-created for bulk upload row ${i + 2}`,
              created_by: assigned_by,
            });

            const memberIds = resolvedAssignees
              .map(({ employee }) => employee?.id)
              .filter(Boolean);
            if (memberIds.length > 0) {
              await newGroup.setMembers(memberIds);
            }

            groupIdForRow = newGroup.id;
          } catch (groupError) {
            const message = `Row ${
              i + 2
            }: Failed to create group for multi-assignee task - ${
              groupError.message
            }`;
            errors.push(message);
          }
        }

        for (const { employee, raw } of resolvedAssignees) {
          const taskToCreate = {
            title: taskData.title,
            description: taskData.description || "",
            status: taskData.status || "Pending",
            due_date: dueDate,
            start_date: toSqlDateOnly(startDateValue),
            assigned_by: assigned_by,
            assigned_to: employee.id,
            department_id: department_id,
            kpi: taskData.kpi || "",
            priority: priorityValue,
            project_id: project_id,
            file_attachment: null,
            group_id: groupIdForRow,
          };

          const createdTaskId = await Task.create(taskToCreate);
          const createdTask = await Task.getTaskById(createdTaskId);

          if (createdTask) {
            if (employee.email) {
              const mailDetails = {
                taskName: createdTask.title,
                targetDate: createdTask.due_date
                  ? new Date(createdTask.due_date).toLocaleDateString()
                  : "-",
                assignedBy: `${decoded.FirstName || decoded.first_name || ""} ${
                  decoded.LastName || decoded.last_name || ""
                }`.trim(),
                assignedDate: createdTask.created_at
                  ? new Date(createdTask.created_at).toLocaleDateString()
                  : new Date().toLocaleDateString(),
                employeeName: `${
                  employee.first_name || employee.FirstName || ""
                } ${employee.last_name || employee.LastName || ""}`.trim(),
                taskSummary: createdTask.description || "",
                priority: createdTask.priority || priorityValue || null,
                startDate: formatDateForDisplay(
                  createdTask.start_date || startDateValue
                ),
              };
              sendTaskAssignmentEmail(employee.email, mailDetails, {
                fromName: `${decoded.FirstName || decoded.first_name || ""} ${
                  decoded.LastName || decoded.last_name || ""
                }`.trim(),
                fromEmail: decoded.email,
              }).catch(() => {});
            }

            GoogleService.syncTaskToGoogle(
              createdTask.id,
              createdTask,
              employee.id
            )
              .then(async (syncResults) => {
                if (syncResults.success) {
                  await Task.updateGoogleSyncStatus(
                    createdTask.id,
                    true,
                    syncResults.googleTaskId,
                    syncResults.googleEventId
                  );
                }
              })
              .catch((error) => {
                if (
                  error.message &&
                  error.message.includes("Google authentication expired")
                ) {
                  console.warn(
                    `Google sync skipped for task ${createdTask.id} - authentication expired`
                  );
                }
              });
          }

          createdTasks.push({
            title: taskData.title,
            employee: `${employee.first_name || ""} ${
              employee.last_name || ""
            }`.trim(),
            assigneeInput: raw,
            taskId: createdTaskId,
          });
        }
      } catch (err) {
        errors.push(`Row ${i + 2}: ${err.message}`);
      }
    }

    // Create a summary message
    let summaryMessage = `Bulk upload completed successfully! `;
    if (createdTasks.length > 0) {
      summaryMessage += `${createdTasks.length} task(s) created. `;
    }
    if (errors.length > 0) {
      summaryMessage += `${errors.length} error(s) encountered. `;
    }
    if (createdTasks.length === 0 && errors.length > 0) {
      summaryMessage = `Bulk upload failed. ${errors.length} error(s) encountered. Please check the errors and try again.`;
    }

    res.json({
      success: createdTasks.length > 0,
      message: summaryMessage,
      createdCount: createdTasks.length,
      errorCount: errors.length,
      createdTasks: createdTasks,
      errors: errors,
      summary: {
        totalRows: dataRows.length,
        successfulTasks: createdTasks.length,
        failedTasks: errors.length,
        successRate:
          dataRows.length > 0
            ? Math.round((createdTasks.length / dataRows.length) * 100)
            : 0,
      },
    });

    if (req.file && req.file.path) {
      fs.unlink(req.file.path, () => {});
    }
  } catch (err) {
    console.error("Bulk upload error:", err);
    res.status(500).json({ message: "Server error during bulk upload" });

    if (req.file && req.file.path) {
      fs.unlink(req.file.path, () => {});
    }
  }
};

// Sync all user tasks to Google
const syncAllUserTasks = async (req, res) => {
  try {
    const userId = req.user.id;
    const GoogleService = require("../services/googleService");

    console.log(`Manual sync requested for user ${userId}`);
    const result = await GoogleService.syncAllUserTasks(userId);

    res.json({
      success: result.success,
      message: result.message,
      syncedCount: result.syncedCount || 0,
      failedCount: result.failedCount || 0,
      errors: result.errors || [],
    });
  } catch (err) {
    console.error("Error in syncAllUserTasks:", err);
    res.status(500).json({
      success: false,
      message: "Server error during sync",
      error: err.message,
    });
  }
};

module.exports = {
  createTask,
  displayData,
  displayTask,
  displayMyTask,
  displaySubordinateTasks,
  syncTaskToGoogle,
  getTaskById,
  updateTask,
  deleteTask,
  bulkUploadTasks,
  syncAllUserTasks,
};
