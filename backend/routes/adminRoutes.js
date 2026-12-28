const express = require("express");
const bcrypt = require("bcryptjs");
const { prisma } = require("../config/db");
const { authenticateAdminToken } = require("../middleware/adminAuth");
const { sendSupportReplyEmail } = require("../services/emailService");

const router = express.Router();

const LIST_LIMIT = 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
];

/* ------------------------------------------------------------------ */
/* Access control: valid token AND an active ADMIN account in the DB   */
/* ------------------------------------------------------------------ */

async function requireAdmin(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.auth.userId },
      select: { id: true, name: true, role: true, isActive: true }
    });

    if (!user || !user.isActive || user.role !== "ADMIN") {
      return res.status(403).json({
        success: false,
        message: "Administrator access is required."
      });
    }

    req.adminId = user.id;
    req.adminName = user.name;
    return next();
  } catch (error) {
    return next(error);
  }
}

router.use(authenticateAdminToken, requireAdmin);

// Ventrix Hire (HR) data, read through Hire's own admin API.
router.use("/hire", require("./hireRoutes"));

const wrap = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

const fail = (res, status, message) =>
  res.status(status).json({ success: false, message });

/* ------------------------------------------------------------------ */
/* Value maps (database enum <-> value used by the admin screens)      */
/* ------------------------------------------------------------------ */

const ROLE_OUT = {
  JOB_SEEKER: "job-seeker",
  COMPANY: "employer",
  ADMIN: "admin"
};
const ROLE_IN = { "job-seeker": "JOB_SEEKER", employer: "COMPANY" };

const APP_STATUS_OUT = (s) => s.toLowerCase().replace(/_/g, "-");
const APP_STATUS_IN = {
  applied: "APPLIED",
  "under-review": "UNDER_REVIEW",
  shortlisted: "SHORTLISTED",
  interview: "INTERVIEW",
  offered: "OFFERED",
  rejected: "REJECTED"
};
const APP_STATUS_LABEL = {
  APPLIED: "Applied",
  UNDER_REVIEW: "Under review",
  SHORTLISTED: "Shortlisted",
  INTERVIEW: "Interview",
  OFFERED: "Offered",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn"
};

const JOB_TYPES = [
  "FULL_TIME", "PART_TIME", "INTERNSHIP", "CONTRACT", "REMOTE"
];
const INTERVIEW_MODES = ["VIDEO", "PHONE", "ONSITE"];
const INTERVIEW_STATUSES = ["SCHEDULED", "COMPLETED", "CANCELLED"];

/* ------------------------------------------------------------------ */
/* Response shapes                                                      */
/* ------------------------------------------------------------------ */

// Companies that post jobs from Ventrix Hire get a placeholder portal account
// with an address like "hire-company-12@hire.invalid". They can't sign in.
function isHireCompany(u) {
  return /@hire\.invalid$/i.test(String(u.email || ""));
}

function userDto(u) {
  let status = "active";
  if (!u.isActive) status = "suspended";
  else if (!u.emailVerified) status = "pending";

  const hire = isHireCompany(u);

  return {
    id: u.id,
    name: u.name,
    email: hire ? "" : u.email,
    role: ROLE_OUT[u.role] || "job-seeker",
    status: hire ? "hire" : status,
    source: hire ? "ventrix-hire" : "website",
    createdAt: u.createdAt
  };
}

function skillList(value) {
  return Array.isArray(value)
    ? value.filter((s) => typeof s === "string" && s.trim()).slice(0, 50)
    : [];
}

function isJobLive(job, now = new Date()) {
  return job.isActive && (!job.expiresAt || job.expiresAt > now);
}

function formatMoney(value, currency) {
  const amount = Number(value).toLocaleString("en-IN");
  return (currency === "INR" ? "₹" : currency + " ") + amount;
}

function formatSalary(job) {
  const { salaryMin, salaryMax, salaryCurrency } = job;
  if (salaryMin == null && salaryMax == null) return "";
  if (salaryMin != null && salaryMax != null) {
    return `${formatMoney(salaryMin, salaryCurrency)} – ${formatMoney(salaryMax, salaryCurrency)}`;
  }
  return formatMoney(salaryMin ?? salaryMax, salaryCurrency);
}

function jobDto(j) {
  return {
    id: j.id,
    title: j.title,
    companyId: j.companyId,
    company: j.company ? j.company.name : "",
    location: j.location || "",
    jobType: j.jobType,
    description: j.description,
    salaryMin: j.salaryMin,
    salaryMax: j.salaryMax,
    salary: formatSalary(j),
    applications: j._count ? j._count.applications : 0,
    status: isJobLive(j) ? "active" : "closed",
    createdAt: j.createdAt
  };
}

function applicationDto(a) {
  return {
    id: a.id,
    candidateName: a.user ? a.user.name : "",
    email: a.user ? a.user.email : "",
    jobTitle: a.job ? a.job.title : "",
    company: a.job && a.job.company ? a.job.company.name : "",
    status: APP_STATUS_OUT(a.status),
    createdAt: a.appliedAt
  };
}

function interviewDto(i) {
  const a = i.application;
  return {
    id: i.id,
    applicationId: i.applicationId,
    candidateName: a && a.user ? a.user.name : "",
    email: a && a.user ? a.user.email : "",
    jobTitle: a && a.job ? a.job.title : "",
    company: a && a.job && a.job.company ? a.job.company.name : "",
    scheduledAt: i.scheduledAt,
    mode: i.mode.toLowerCase(),
    status: i.status.toLowerCase(),
    createdAt: i.createdAt
  };
}

const jobInclude = {
  company: { select: { name: true } },
  _count: { select: { applications: true } }
};
const applicationInclude = {
  user: { select: { name: true, email: true } },
  job: { select: { title: true, company: { select: { name: true } } } }
};
const interviewInclude = { application: { include: applicationInclude } };

/* ------------------------------------------------------------------ */
/* Small helpers                                                        */
/* ------------------------------------------------------------------ */

function cleanText(value, max) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text && text.length <= max ? text : null;
}

function isValidEmail(email) {
  return (
    typeof email === "string" &&
    email.length <= 191 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

// The browser sends its UTC offset (minutes) so "today" and the chart
// days match the admin's local calendar.
function readOffset(query) {
  const n = Number(query.tzOffset);
  return Number.isFinite(n) && Math.abs(n) <= 14 * 60 ? Math.round(n) : 0;
}

function startOfLocalDay(offsetMin, daysAgo = 0) {
  const localNow = Date.now() - offsetMin * 60000;
  const localMidnight = Math.floor(localNow / DAY_MS) * DAY_MS;
  return new Date(localMidnight - daysAgo * DAY_MS + offsetMin * 60000);
}

function rangeStart(range, offsetMin) {
  if (range === "today") return startOfLocalDay(offsetMin);
  if (["7", "30", "90"].includes(range)) {
    return startOfLocalDay(offsetMin, Number(range) - 1);
  }
  return null;
}

async function notifyUser(userId, title, message) {
  try {
    await prisma.notification.create({
      data: { userId, title, message, type: "GENERAL" }
    });
  } catch (error) {
    console.error("Admin notification failed:", error.message);
  }
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                            */
/* ------------------------------------------------------------------ */

router.get("/dashboard", wrap(async (req, res) => {
  const offset = readOffset(req.query);
  const range = String(req.query.range || "all");
  const roleFilter = String(req.query.role || "all");
  const jobStatus = String(req.query.jobStatus || "active");
  const appStatus = String(req.query.appStatus || "all");
  const now = new Date();
  const start = rangeStart(range, offset);

  const created = (field) => (start ? { [field]: { gte: start } } : {});

  const userWhere = {
    ...created("createdAt"),
    role: ROLE_IN[roleFilter] || { in: ["JOB_SEEKER", "COMPANY"] }
  };

  const liveJob = {
    isActive: true,
    OR: [{ expiresAt: null }, { expiresAt: { gt: now } }]
  };
  const closedJob = {
    OR: [{ isActive: false }, { expiresAt: { lte: now } }]
  };
  const jobWhere = {
    ...created("createdAt"),
    ...(jobStatus === "closed"
      ? closedJob
      : jobStatus === "all"
        ? {}
        : liveJob)
  };

  const appWhere = created("appliedAt");
  const shownWhere = {
    ...appWhere,
    ...(APP_STATUS_IN[appStatus] ? { status: APP_STATUS_IN[appStatus] } : {})
  };

  const seriesStart = startOfLocalDay(offset, 13);

  const [
    userGroups, jobs, shownApps, appGroups, interviews, recent, seriesRows
  ] = await Promise.all([
    prisma.user.groupBy({
      by: ["role"], where: userWhere, _count: { _all: true }
    }),
    prisma.job.count({ where: jobWhere }),
    prisma.application.count({ where: shownWhere }),
    prisma.application.groupBy({
      by: ["status"], where: appWhere, _count: { _all: true }
    }),
    prisma.interview.count({ where: created("createdAt") }),
    prisma.application.findMany({
      where: shownWhere,
      orderBy: { appliedAt: "desc" },
      take: 5,
      include: applicationInclude
    }),
    prisma.application.findMany({
      where: { appliedAt: { gte: seriesStart } },
      select: { appliedAt: true }
    })
  ]);

  const usersBy = (role) =>
    (userGroups.find((g) => g.role === role) || { _count: { _all: 0 } })
      ._count._all;
  const appsBy = (...statuses) =>
    appGroups
      .filter((g) => statuses.includes(g.status))
      .reduce((sum, g) => sum + g._count._all, 0);

  const series = [];
  for (let i = 13; i >= 0; i--) {
    const from = startOfLocalDay(offset, i);
    const to = new Date(from.getTime() + DAY_MS);
    const local = new Date(from.getTime() - offset * 60000);
    series.push({
      label: `${String(local.getUTCDate()).padStart(2, "0")} ${MONTHS[local.getUTCMonth()]}`,
      value: seriesRows.filter(
        (r) => r.appliedAt >= from && r.appliedAt < to
      ).length
    });
  }

  res.json({
    success: true,
    stats: {
      totalUsers: usersBy("JOB_SEEKER") + usersBy("COMPANY"),
      jobSeekers: usersBy("JOB_SEEKER"),
      employers: usersBy("COMPANY"),
      jobs,
      totalApplications: shownApps,
      interviews,
      offered: appsBy("OFFERED"),
      rejected: appsBy("REJECTED")
    },
    series,
    funnel: {
      applied: appsBy("APPLIED", "UNDER_REVIEW"),
      shortlisted: appsBy("SHORTLISTED"),
      interview: appsBy("INTERVIEW"),
      offered: appsBy("OFFERED"),
      rejected: appsBy("REJECTED")
    },
    recentApplications: recent.map(applicationDto)
  });
}));

/* ------------------------------------------------------------------ */
/* Users                                                                */
/* ------------------------------------------------------------------ */

router.get("/users", wrap(async (req, res) => {
  // Job portal accounts only: companies copied in from Ventrix Hire are managed on the Hire side.
  const users = await prisma.user.findMany({
    where: { NOT: { email: { endsWith: "@hire.invalid" } } },
    orderBy: { createdAt: "desc" },
    take: LIST_LIMIT,
    select: {
      id: true, name: true, email: true, role: true,
      isActive: true, emailVerified: true, createdAt: true
    }
  });

  const ids = users.map((u) => u.id);
  const [profiles, appCounts, providers] = await Promise.all([
    prisma.profile.findMany({
      where: { userId: { in: ids } },
      select: { userId: true, phone: true, location: true, headline: true, completion: true }
    }),
    prisma.application.groupBy({
      by: ["userId"], where: { userId: { in: ids } }, _count: { _all: true }
    }),
    prisma.oAuthAccount.findMany({
      where: { userId: { in: ids } }, select: { userId: true, provider: true }
    })
  ]);
  const profileOf = new Map(profiles.map((p) => [p.userId, p]));
  const appsOf = new Map(appCounts.map((g) => [g.userId, g._count._all]));

  res.json({
    success: true,
    items: users.map((u) => {
      const p = profileOf.get(u.id) || {};
      return {
        ...userDto(u),
        phone: p.phone || "",
        location: p.location || "",
        headline: p.headline || "",
        completion: p.completion || 0,
        applications: appsOf.get(u.id) || 0,
        signIn: [
          ...new Set(providers.filter((x) => x.userId === u.id).map((x) => x.provider))
        ].join(", ")
      };
    })
  });
}));

// Everything the website knows about one user, for the admin "View" panel.
router.get("/users/:id", wrap(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    select: {
      id: true, name: true, email: true, role: true,
      isActive: true, emailVerified: true, createdAt: true, updatedAt: true
    }
  });
  if (!user) return fail(res, 404, "User not found.");

  const userId = user.id;
  const [
    profile, providers, applications, savedJobs, resumes, analyses,
    interviews, coverLetters, roadmaps, salaryReports, postedJobs
  ] = await Promise.all([
    prisma.profile.findUnique({ where: { userId } }),
    prisma.oAuthAccount.findMany({ where: { userId }, select: { provider: true } }),
    prisma.application.findMany({
      where: { userId },
      orderBy: { appliedAt: "desc" },
      take: 20,
      include: applicationInclude
    }),
    prisma.savedJob.count({ where: { userId } }),
    prisma.resume.count({ where: { userId } }),
    prisma.resumeAnalysis.findMany({
      where: { userId }, orderBy: { createdAt: "desc" }, take: 1
    }),
    prisma.mockInterview.findMany({
      where: { userId }, orderBy: { createdAt: "desc" },
      select: { role: true, overallScore: true, status: true, createdAt: true }
    }),
    prisma.coverLetter.count({ where: { userId } }),
    prisma.careerRoadmap.findMany({ where: { userId }, select: { targetRole: true } }),
    prisma.salaryInsight.count({ where: { userId } }),
    user.role === "COMPANY"
      ? prisma.job.count({ where: { companyId: userId } })
      : Promise.resolve(0)
  ]);

  const completed = interviews.filter((i) => i.status === "COMPLETED");
  const latestScore = analyses[0] || null;

  res.json({
    success: true,
    item: {
      ...userDto(user),
      emailVerified: user.emailVerified,
      updatedAt: user.updatedAt,
      signIn: [...new Set(providers.map((p) => p.provider))],
      profile: profile
        ? {
            phone: profile.phone || "",
            location: profile.location || "",
            headline: profile.headline || "",
            bio: profile.bio || "",
            skills: skillList(profile.skills),
            education: profile.education || "",
            experience: profile.experience || "",
            preferredRole: profile.preferredRole || "",
            preferredLocation: profile.preferredLocation || "",
            jobType: profile.jobType || "",
            linkedinUrl: profile.linkedinUrl || "",
            githubUrl: profile.githubUrl || "",
            portfolioUrl: profile.portfolioUrl || "",
            completion: profile.completion || 0,
            updatedAt: profile.updatedAt
          }
        : null,
      activity: {
        applications: applications.length,
        savedJobs,
        resumes,
        latestResumeScore: latestScore
          ? { score: latestScore.matchScore, role: latestScore.targetRole, at: latestScore.createdAt }
          : null,
        mockInterviews: interviews.length,
        mockInterviewsCompleted: completed.length,
        bestInterviewScore: completed.reduce(
          (best, i) => Math.max(best, i.overallScore || 0), 0
        ) || null,
        coverLetters,
        roadmaps: roadmaps.map((r) => r.targetRole),
        salaryReports,
        postedJobs
      },
      applications: applications.map(applicationDto)
    }
  });
}));

router.post("/users", wrap(async (req, res) => {
  const name = cleanText(req.body?.name, 100);
  const email = String(req.body?.email || "").trim().toLowerCase();
  const role = ROLE_IN[req.body?.role];
  const password = req.body?.password;

  if (!name) return fail(res, 400, "Enter the user's name (up to 100 characters).");
  if (!isValidEmail(email)) return fail(res, 400, "Enter a valid email address.");
  if (!role) return fail(res, 400, "Choose a role: job seeker or employer.");
  if (typeof password !== "string" || password.length < 8 || password.length > 72) {
    return fail(res, 400, "The temporary password must be 8 to 72 characters.");
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return fail(res, 409, "An account with this email already exists.");

  const user = await prisma.user.create({
    data: {
      name,
      email,
      role,
      passwordHash: await bcrypt.hash(password, 12),
      emailVerified: true,
      isActive: true
    }
  });
  res.status(201).json({ success: true, item: userDto(user) });
}));

async function loadManageableUser(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) {
    fail(res, 404, "User not found.");
    return null;
  }
  if (user.id === req.adminId) {
    fail(res, 400, "You can't change your own account here.");
    return null;
  }
  if (user.role === "ADMIN") {
    fail(res, 403, "Administrator accounts can't be changed here.");
    return null;
  }
  if (isHireCompany(user)) {
    fail(res, 400, "This company is managed in Ventrix Hire. Change it there.");
    return null;
  }
  return user;
}

router.patch("/users/:id", wrap(async (req, res) => {
  const status = req.body?.status;
  if (!["active", "suspended"].includes(status)) {
    return fail(res, 400, "Status must be active or suspended.");
  }
  const user = await loadManageableUser(req, res);
  if (!user) return;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { isActive: status === "active" }
  });
  res.json({ success: true, item: userDto(updated) });
}));

router.delete("/users/:id", wrap(async (req, res) => {
  const user = await loadManageableUser(req, res);
  if (!user) return;

  try {
    await prisma.user.delete({ where: { id: user.id } });
  } catch (error) {
    if (error.code === "P2003") {
      return fail(
        res, 409,
        "This company still has job postings. Delete or close its jobs first."
      );
    }
    throw error;
  }
  res.json({ success: true });
}));

/* ------------------------------------------------------------------ */
/* Jobs                                                                 */
/* ------------------------------------------------------------------ */

function optionalMoney(value) {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 1000000000 ? n : NaN;
}

// Returns { data } or { error }. With partial = true only sent fields are used.
async function parseJobInput(body, partial) {
  const data = {};
  const has = (key) => body && body[key] !== undefined;

  if (!partial || has("title")) {
    const title = cleanText(body?.title, 191);
    if (!title) return { error: "Enter a job title (up to 191 characters)." };
    data.title = title;
  }
  if (!partial || has("description")) {
    const description = cleanText(body?.description, 20000);
    if (!description) return { error: "Enter the job description." };
    data.description = description;
  }
  if (!partial || has("location")) {
    const raw = body?.location;
    if (raw && typeof raw === "string" && raw.trim().length > 191) {
      return { error: "Location is too long." };
    }
    data.location = raw && typeof raw === "string" ? raw.trim() || null : null;
  }
  if (!partial || has("jobType")) {
    if (!JOB_TYPES.includes(body?.jobType)) return { error: "Choose a job type." };
    data.jobType = body.jobType;
  }
  if (!partial || has("salaryMin")) data.salaryMin = optionalMoney(body?.salaryMin);
  if (!partial || has("salaryMax")) data.salaryMax = optionalMoney(body?.salaryMax);
  if (
    Number.isNaN(data.salaryMin) || Number.isNaN(data.salaryMax)
  ) {
    return { error: "Salary must be a whole number of rupees." };
  }
  if (
    data.salaryMin != null && data.salaryMax != null &&
    data.salaryMin > data.salaryMax
  ) {
    return { error: "Minimum salary can't be higher than maximum salary." };
  }
  if (!partial || has("companyId")) {
    const company = await prisma.user.findFirst({
      where: { id: String(body?.companyId || ""), role: "COMPANY" },
      select: { id: true }
    });
    if (!company) return { error: "Choose a valid company account." };
    data.companyId = company.id;
  }
  if (has("status")) {
    if (!["active", "closed"].includes(body.status)) {
      return { error: "Status must be active or closed." };
    }
    data.isActive = body.status === "active";
  }
  return { data };
}

router.get("/jobs", wrap(async (req, res) => {
  const jobs = await prisma.job.findMany({
    orderBy: { createdAt: "desc" },
    take: LIST_LIMIT,
    include: jobInclude
  });
  res.json({ success: true, items: jobs.map(jobDto) });
}));

router.post("/jobs", wrap(async (req, res) => {
  const { data, error } = await parseJobInput(req.body, false);
  if (error) return fail(res, 400, error);

  const job = await prisma.job.create({ data, include: jobInclude });
  res.status(201).json({ success: true, item: jobDto(job) });
}));

router.patch("/jobs/:id", wrap(async (req, res) => {
  const existing = await prisma.job.findUnique({ where: { id: req.params.id } });
  if (!existing) return fail(res, 404, "Job not found.");

  const { data, error } = await parseJobInput(req.body, true);
  if (error) return fail(res, 400, error);

  // Compare with the stored salary when only one side is edited.
  const min = data.salaryMin !== undefined ? data.salaryMin : existing.salaryMin;
  const max = data.salaryMax !== undefined ? data.salaryMax : existing.salaryMax;
  if (min != null && max != null && min > max) {
    return fail(res, 400, "Minimum salary can't be higher than maximum salary.");
  }

  // Reopening an expired job would otherwise leave it closed.
  if (
    data.isActive === true &&
    existing.expiresAt && existing.expiresAt <= new Date()
  ) {
    data.expiresAt = null;
  }

  const job = await prisma.job.update({
    where: { id: existing.id },
    data,
    include: jobInclude
  });
  res.json({ success: true, item: jobDto(job) });
}));

router.delete("/jobs/:id", wrap(async (req, res) => {
  try {
    await prisma.job.delete({ where: { id: req.params.id } });
  } catch (error) {
    if (error.code === "P2025") return fail(res, 404, "Job not found.");
    throw error;
  }
  res.json({ success: true });
}));

/* ------------------------------------------------------------------ */
/* Applications                                                         */
/* ------------------------------------------------------------------ */

router.get("/applications", wrap(async (req, res) => {
  const applications = await prisma.application.findMany({
    orderBy: { appliedAt: "desc" },
    take: LIST_LIMIT,
    include: applicationInclude
  });
  res.json({ success: true, items: applications.map(applicationDto) });
}));

router.patch("/applications/:id", wrap(async (req, res) => {
  const status = APP_STATUS_IN[req.body?.status];
  if (!status) return fail(res, 400, "Choose a valid application status.");

  const existing = await prisma.application.findUnique({
    where: { id: req.params.id },
    include: applicationInclude
  });
  if (!existing) return fail(res, 404, "Application not found.");
  if (existing.status === "WITHDRAWN") {
    return fail(res, 409, "The candidate withdrew this application. It can't be changed.");
  }

  if (existing.status === status) {
    return res.json({ success: true, item: applicationDto(existing) });
  }

  const updated = await prisma.application.update({
    where: { id: existing.id },
    data: { status },
    include: applicationInclude
  });

  await notifyUser(
    existing.userId,
    "Application status updated",
    `Your application for ${existing.job.title} at ${existing.job.company.name} is now: ${APP_STATUS_LABEL[status]}.`
  );

  res.json({ success: true, item: applicationDto(updated) });
}));

/* ------------------------------------------------------------------ */
/* Interviews                                                           */
/* ------------------------------------------------------------------ */

router.get("/interviews", wrap(async (req, res) => {
  const interviews = await prisma.interview.findMany({
    orderBy: { scheduledAt: "desc" },
    take: LIST_LIMIT,
    include: interviewInclude
  });
  res.json({ success: true, items: interviews.map(interviewDto) });
}));

router.post("/interviews", wrap(async (req, res) => {
  const scheduledAt = new Date(req.body?.scheduledAt);
  const mode = String(req.body?.mode || "").toUpperCase();

  if (Number.isNaN(scheduledAt.getTime())) {
    return fail(res, 400, "Choose the interview date and time.");
  }
  if (!INTERVIEW_MODES.includes(mode)) {
    return fail(res, 400, "Choose an interview mode.");
  }

  const application = await prisma.application.findUnique({
    where: { id: String(req.body?.applicationId || "") },
    include: applicationInclude
  });
  if (!application) return fail(res, 404, "Application not found.");
  if (["REJECTED", "WITHDRAWN"].includes(application.status)) {
    return fail(res, 409, "You can't schedule an interview for a rejected or withdrawn application.");
  }

  const [interview] = await prisma.$transaction([
    prisma.interview.create({
      data: { applicationId: application.id, scheduledAt, mode },
      include: interviewInclude
    }),
    prisma.application.update({
      where: { id: application.id },
      data: { status: application.status === "OFFERED" ? "OFFERED" : "INTERVIEW" }
    })
  ]);

  await notifyUser(
    application.userId,
    "Interview scheduled",
    `An interview for ${application.job.title} at ${application.job.company.name} is scheduled for ${scheduledAt.toUTCString()}.`
  );

  res.status(201).json({ success: true, item: interviewDto(interview) });
}));

router.patch("/interviews/:id", wrap(async (req, res) => {
  const status = String(req.body?.status || "").toUpperCase();
  if (!INTERVIEW_STATUSES.includes(status)) {
    return fail(res, 400, "Status must be scheduled, completed or cancelled.");
  }

  let interview;
  try {
    interview = await prisma.interview.update({
      where: { id: req.params.id },
      data: { status },
      include: interviewInclude
    });
  } catch (error) {
    if (error.code === "P2025") return fail(res, 404, "Interview not found.");
    throw error;
  }
  res.json({ success: true, item: interviewDto(interview) });
}));

/* ------------------------------------------------------------------ */
/* Support tickets (sent by job seekers from Support tickets)          */
/* ------------------------------------------------------------------ */

const TICKET_STATUS = ["new", "contacted", "follow_up", "closed"];

function ticketDto(t) {
  return {
    id: t.id,
    ticket: t.ticketNumber,
    name: t.name,
    email: t.email,
    phone: t.phone || "",
    category: t.category,
    subject: t.subject,
    description: t.description,
    priority: t.priority,
    status: t.status,
    reply: t.adminReply || "",
    repliedAt: t.repliedAt,
    createdAt: t.createdAt
  };
}

router.get("/support", wrap(async (req, res) => {
  const tickets = await prisma.supportTicket.findMany({
    orderBy: { createdAt: "desc" },
    take: LIST_LIMIT
  });
  res.json({ success: true, items: tickets.map(ticketDto) });
}));

router.patch("/support/:id", wrap(async (req, res) => {
  const status = req.body?.status;
  if (!TICKET_STATUS.includes(status)) return fail(res, 400, "Invalid ticket status.");
  try {
    const ticket = await prisma.supportTicket.update({
      where: { id: req.params.id },
      data: { status }
    });
    res.json({ success: true, item: ticketDto(ticket) });
  } catch (error) {
    if (error.code === "P2025") return fail(res, 404, "Ticket not found.");
    throw error;
  }
}));

// Email the reply to the job seeker and keep it on the ticket, where they
// can also read it under Support tickets.
router.post("/support/:id/reply", wrap(async (req, res) => {
  const message = String(req.body?.message || "").trim().slice(0, 5000);
  if (message.length < 2) return fail(res, 400, "Write a reply first.");
  const status = req.body?.status || "contacted";
  if (!TICKET_STATUS.includes(status) || status === "new") {
    return fail(res, 400, "Invalid ticket status.");
  }

  const ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
  if (!ticket) return fail(res, 404, "Ticket not found.");

  try {
    await sendSupportReplyEmail({ ticket, message });
  } catch (error) {
    console.error("Support reply email failed:", error.message);
    return fail(res, 502, "The reply email could not be sent, so the reply was not saved. Please try again.");
  }

  const stamp = new Date().toLocaleString("en-IN", {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
    timeZone: "Asia/Kolkata"
  });
  const entry = `${stamp}\n${message}`;
  const updated = await prisma.supportTicket.update({
    where: { id: ticket.id },
    data: {
      adminReply: ticket.adminReply ? `${ticket.adminReply}\n\n${entry}` : entry,
      repliedAt: new Date(),
      status
    }
  });
  res.json({ success: true, item: ticketDto(updated) });
}));

/* ------------------------------------------------------------------ */

router.use((error, req, res, next) => {
  console.error("Admin API error:", error);
  if (res.headersSent) return next(error);
  return res.status(500).json({
    success: false,
    message: "Something went wrong on the server. Please try again."
  });
});

module.exports = router;
