const nodemailer = require("nodemailer");

const formatPriorityLabel = (value) => {
  if (!value && value !== 0) return "Normal";
  const str = String(value).trim();
  if (!str) return "Normal";
  return (
    str
      .split(/[\s_-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(" ") || "Normal"
  );
};

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.GMAIL_USER, // Your Gmail address
    pass: process.env.GMAIL_PASS, // App password (not your Gmail password)
  },
});

function renderTaskAssignmentEmail(vars) {
  const {
    appUrl,
    companyName,
    productName,
    logoSrc,
    employeeName,
    taskName,
    targetDate,
    priority,
    assignedBy,
    assignedDate,
    taskSummary,
    taskUrl,
    supportEmail,
    department,
    references,
    year,
    companyAddress,
    isGroupAssignment,
    groupName,
    groupMembers,
  } = vars;

  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="X-UA-Compatible" content="IE=edge" />
    <meta name="x-apple-disable-message-reformatting"> 
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <title>Task Assigned</title>
    <!--[if mso]>
      <noscript>
        <xml>
          <o:OfficeDocumentSettings>
            <o:AllowPNG/>
            <o:PixelsPerInch>96</o:PixelsPerInch>
          </o:OfficeDocumentSettings>
        </xml>
      </noscript>
    <![endif]-->
    <style>
      @media (prefers-color-scheme: dark) {
        body, table, td, p, a { color: #e6e6e6 !important; }
        .bg { background-color: #121212 !important; }
        .card { background-color: #1e1e1e !important; border-color: #2a2a2a !important; }
        .muted { color: #a7a7a7 !important; }
        .btn { background-color: #2a6ef2 !important; }
        .divider { border-color: #333 !important; }
      }
      @media only screen and (max-width: 600px){
        .container { width: 100% !important; }
        .px-24 { padding-left: 16px !important; padding-right: 16px !important; }
        .py-20 { padding-top: 16px !important; padding-bottom: 16px !important; }
        .sm-center { text-align: center !important; }
        .stack { display: block !important; width: 100% !important; }
      }
      a[x-apple-data-detectors]{ color: inherit !important; text-decoration: none !important; }
      u + #body a { color: #0b5fff; }
    </style>
  </head>
  <body id="body" class="bg" style="margin:0; padding:0; background-color:#f4f6f8; -webkit-text-size-adjust:100%;">
    <div style="display:none; overflow:hidden; line-height:1px; opacity:0; max-height:0; max-width:0;">
      You have been assigned a new task — ${taskName} — due ${targetDate}.
    </div>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f4f6f8;" class="bg">
      <tr>
        <td align="center" style="padding:24px 12px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" class="container" style="width:600px; max-width:600px;">
            <tr>
              <td class="px-24" style="padding: 8px 24px 0 24px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td class="stack sm-center" style="padding:12px 0;">
                      <a href="${appUrl}" target="_blank" style="text-decoration:none; display:inline-block;">
                        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                          <tr>
                            <td valign="middle" style="padding-right:10px;">
                              <span style="font-family:Arial, Helvetica, sans-serif; font-size:18px; font-weight:700; color:#0a0a0a; white-space:nowrap; display:inline-block;">${companyName}</span>
                            </td>
                            ${logoSrc
      ? `
                            <td valign="middle">
                              <img src="${logoSrc}" height="36" alt="${companyName}" style="display:block; border:0; height:36px; width:auto; max-width:160px;">
                            </td>`
      : ""
    }
                          </tr>
                        </table>
                      </a>
                    </td>
                    <td align="right" class="stack sm-center" style="padding:12px 0; font-family:Arial, Helvetica, sans-serif; font-size:12px; color:#6b7280;">
                      <span class="muted">Automated notification</span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td class="px-24" style="padding: 8px 24px 0 24px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="card" style="background-color:#ffffff; border:1px solid #e5e7eb; border-radius:8px; overflow:hidden;">
                  <tr>
                    <td class="py-20" style="padding:24px;">
                      <h1 style="margin:0 0 8px 0; font-family:Arial, Helvetica, sans-serif; font-size:20px; line-height:28px; color:#111827;">New task assigned</h1>
                      <p style="margin:0; font-family:Arial, Helvetica, sans-serif; font-size:14px; line-height:22px; color:#374151;">Hello ${employeeName},<br>You have been assigned a new task in <strong>${productName}</strong>.</p>
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:16px;">
                        <tr>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#111827; padding:6px 0; width:160px;">Task Name</td>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#374151; padding:6px 0;">: <strong>${taskName}</strong></td>
                        </tr>
                        <tr>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#111827; padding:6px 0;">Target Date</td>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#374151; padding:6px 0;">: ${targetDate}</td>
                        </tr>
                        <tr>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#111827; padding:6px 0;">Priority</td>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#374151; padding:6px 0;">: ${priority}</td>
                        </tr>
                        <tr>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#111827; padding:6px 0;">Assigned By</td>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#374151; padding:6px 0;">: ${assignedBy}</td>
                        </tr>
                        <tr>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#111827; padding:6px 0;">Date of Assignment</td>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#374151; padding:6px 0;">: ${assignedDate}</td>
                        </tr>
                        ${isGroupAssignment
      ? `
                        <tr>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#111827; padding:6px 0;">Group Assignment</td>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#374151; padding:6px 0;">: <strong>${groupName}</strong></td>
                        </tr>
                        <tr>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#111827; padding:6px 0;">Group Members</td>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#374151; padding:6px 0;">: ${groupMembers}</td>
                        </tr>
                        `
      : ""
    }
                        <tr>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#111827; padding:6px 0; vertical-align:top;">Summary</td>
                          <td style="font-family:Arial, Helvetica, sans-serif; font-size:14px; color:#374151; padding:6px 0;">: ${taskSummary}</td>
                        </tr>
                      </table>
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:20px;">
                        <tr>
                          <td align="left">
                            <a href="${taskUrl}" target="_blank" class="btn" style="background-color:#0b5fff; border-radius:6px; color:#ffffff; display:inline-block; font-family:Arial, Helvetica, sans-serif; font-size:14px; font-weight:600; line-height:44px; text-align:center; text-decoration:none; width:200px;">View Task</a>
                          </td>
                        </tr>
                      </table>
                      <p style="margin:20px 0 0 0; font-family:Arial, Helvetica, sans-serif; font-size:13px; line-height:20px; color:#4b5563;">Need help or found an issue? Reply to this email or contact <a href="mailto:${supportEmail}" style="color:#0b5fff; text-decoration:underline;">${supportEmail}</a>.</p>
                      <hr class="divider" style="border:none; border-top:1px solid #e5e7eb; margin:20px 0;">
                      <p style="margin:0 0 6px 0; font-family:Arial, Helvetica, sans-serif; font-size:13px; color:#6b7280;"><strong>Assignee:</strong> ${employeeName} &nbsp;|&nbsp; <strong>Department:</strong> ${department}</p>
                      <p style="margin:0; font-family:Arial, Helvetica, sans-serif; font-size:13px; color:#6b7280;"><strong>References:</strong> ${references}</p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td class="px-24" style="padding: 16px 24px 32px 24px;">
                <p class="muted" style="margin:0 0 6px 0; font-family:Arial, Helvetica, sans-serif; font-size:12px; color:#6b7280;">This is an automated message from ${productName}. Please do not share sensitive information over email.</p>
                <p class="muted" style="margin:0; font-family:Arial, Helvetica, sans-serif; font-size:12px; color:#6b7280;">© ${year} ${companyName} · ${companyAddress}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>`;
}

async function sendOTPEmail(to, otp) {
  const mailOptions = {
    from: process.env.GMAIL_USER,
    to,
    subject: "Your OTP for Password Reset",
    text: `Your OTP is: ${otp}. It is valid for 10 minutes.`,
  };
  await transporter.sendMail(mailOptions);
}

async function sendTaskAssignmentEmail(to, taskDetails, sender = {}) {
  try {
    const {
      taskName,
      targetDate,
      assignedBy,
      assignedDate,
      employeeName = "",
      taskSummary = "",
      priority = "Normal",
      department = "",
      references = "",
      isGroupAssignment = false,
      groupName = "",
      groupMembers = "",
    } = taskDetails;

    const fromName = sender.fromName || assignedBy || "RELAY";
    const fromEmail = process.env.GMAIL_USER; // must be authenticated account
    const replyTo = sender.fromEmail || undefined;

    const appUrl = process.env.FRONTEND_URL || "http://localhost:3000";
    const taskUrl = `${appUrl}/task`;
    const companyName = process.env.COMPANY_NAME || "RELAY";
    const productName = process.env.PRODUCT_NAME || "RELAY";
    const logoUrl = process.env.COMPANY_LOGO_URL || "";
    const logoPath = process.env.COMPANY_LOGO_PATH || "";
    const supportEmail = process.env.SUPPORT_EMAIL || process.env.GMAIL_USER;
    const companyAddress = process.env.COMPANY_ADDRESS || "";
    const year = new Date().getFullYear();

    // Choose logo source: prefer CID if local file provided
    const useCid = !!logoPath;
    const logoCid = useCid ? "relaylogo@relay" : undefined;
    const logoSrc = useCid ? `cid:${logoCid}` : logoUrl || "";

    const html = renderTaskAssignmentEmail({
      appUrl,
      companyName,
      productName,
      logoSrc,
      employeeName,
      taskName,
      targetDate,
      priority: formatPriorityLabel(priority),
      assignedBy,
      assignedDate,
      taskSummary,
      taskUrl,
      supportEmail,
      department,
      references,
      year,
      companyAddress,
      isGroupAssignment,
      groupName,
      groupMembers,
    });

    const mailOptions = {
      from: `${fromName} <${fromEmail}>`,
      to,
      replyTo,
      subject: `New Task Assigned: ${taskName}`,
      html,
      attachments: useCid
        ? [
          {
            filename: "relay.png",
            path: logoPath,
            cid: logoCid,
          },
        ]
        : undefined,
    };
    return await transporter.sendMail(mailOptions);
  } catch (err) {
    console.log("sendTaskAssignmentEmail error: ", err);
  }
}

module.exports = { sendOTPEmail, sendTaskAssignmentEmail };
