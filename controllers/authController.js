// Authentication and user account controller
// Handles login/logout, user management, OTP-based reset, and Google OAuth
const bcrypt = require("bcryptjs");
const { signToken } = require("../utils/jwt");
const { sendOTPEmail } = require("../utils/email");
const {
  User: SUser,
  Department: SDepartment,
  Designation: SDesignation,
  PasswordResetToken: SPasswordResetToken,
} = require("../models");
const { Op, fn, col, where } = require("sequelize");
const { getAuthUrl, getTokensFromCode } = require("../config/google");
const GoogleService = require("../services/googleService");

// NOTE: Do not hardcode secrets. Configure JWT via environment variables.
const JWT_SECRET = process.env.JWT_SECRET;

// Domain allowlist for authentication
const ALLOWED_DOMAINS = new Set([
  "limeroad.com",
  "vmart.co.in",
  "vmartretail.com",
]);

const buildCookieOptions = (overrides = {}) => {
  const secure = process.env.NODE_ENV === "production";
  const rawCookieDomain = process.env.COOKIE_DOMAIN;
  const domain =
    rawCookieDomain && rawCookieDomain.includes(".")
      ? rawCookieDomain
      : undefined;

  const base = {
    httpOnly: true,
    secure,
    sameSite: secure ? "None" : "Lax",
    path: "/",
    domain,
  };

  return { ...base, ...overrides };
};

const getEmailDomain = (email) => {
  try {
    return (
      String(email || "")
        .toLowerCase()
        .split("@")[1] || ""
    );
  } catch {
    return "";
  }
};

const getEmployeeList = async (req, res) => {
  try {
    const list = await SUser.findAll({
      attributes: ["id", "first_name", "last_name", "email", "department_id"],
    });
    const mapped = list.map((u) => ({
      id: u.id,
      FirstName: u.first_name,
      LastName: u.last_name,
      email: u.email,
      department_id: u.department_id,
    }));
    res.json(mapped);
  } catch (err) {
    res.status(500).json({ message: "Server Error" });
  }
};

const getDepartments = async (req, res) => {
  try {
    const departments = await SDepartment.findAll({
      attributes: ["id", "name"],
    });
    res.json(departments);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

const getDepartmentById = async (req, res) => {
  try {
    const department = await SDepartment.findByPk(req.params.id, {
      attributes: ["id", "name"],
    });
    if (!department) return res.status(404).json({ message: "Not found" });
    res.json(department);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

const getDesignations = async (req, res) => {
  try {
    const designations = await SDesignation.findAll({
      attributes: ["id", "name"],
      order: [["name", "ASC"]],
    });
    res.json(designations);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

const getDesignationById = async (req, res) => {
  try {
    const designation = await SDesignation.findByPk(req.params.id, {
      attributes: ["id", "name"],
    });
    if (!designation) return res.status(404).json({ message: "Not found" });
    res.json(designation);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

// --- Public self-registration ---
const registerUser = async (req, res) => {
  try {
    const { FirstName, LastName, email, password, department_id } =
      req.body || {};

    if (!FirstName || !LastName || !email || !password) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    const domain = getEmailDomain(email);
    if (!ALLOWED_DOMAINS.has(domain)) {
      return res.status(403).json({ message: "Email domain is not allowed" });
    }

    const existingUser = await SUser.findOne({
      where: { email },
      attributes: ["id", "password_hash"],
    });

    const password_hash = await bcrypt.hash(password, 10);

    if (existingUser) {
      if (existingUser.password_hash) {
        return res
          .status(400)
          .json({ message: "You already registered. Please login." });
      }

      await existingUser.update({
        password_hash,
        first_name: FirstName,
        last_name: LastName,
        department_id: department_id || null,
      });

      return res.json({ message: "User registered successfully" });
    }

    const empSuffix = String(Date.now()).slice(-7);
    const employee_code = `EMP${empSuffix}`;

    await SUser.create({
      employee_code,
      first_name: FirstName,
      last_name: LastName,
      email,
      password_hash,
      department_id: department_id || null,
    });

    return res.status(201).json({ message: "Account created successfully" });
  } catch (err) {
    if (err?.name === "SequelizeUniqueConstraintError") {
      return res
        .status(409)
        .json({ message: "Email or EmpCode already exists" });
    }
    console.error("registerUser error:", err);
    return res.status(500).json({ message: "Server error" });
  }
};

const createUser = async (req, res) => {
  const { EmpCode } = req.body;
  try {
    const existingUser = await SUser.findOne({
      where: { employee_code: EmpCode },
      attributes: ["id"],
    });
    if (existingUser) {
      return res.status(400).json({ message: "EmpCode already exists" });
    }
    const {
      password,
      email,
      FirstName,
      LastName,
      Location,
      department_id,
      ContactNo,
    } = req.body;
    const password_hash = await bcrypt.hash(password, 10);
    await SUser.create({
      employee_code: EmpCode,
      password_hash,
      email,
      first_name: FirstName,
      last_name: LastName,
      location: Location,
      department_id,
      contact_no: ContactNo,
    });
    res.json({ message: "User created successfully" });
  } catch (err) {
    if (err && err.name === "SequelizeUniqueConstraintError") {
      return res
        .status(409)
        .json({ message: "Email or EmpCode already exists" });
    }
    console.error("createUser error:", err);
    res.status(500).json({ message: err.message || "Server error" });
  }
};

const loginUser = async (req, res) => {
  const { email, password, remember } = req.body;
  try {

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    // Enforce domain allowlist
    const domain = getEmailDomain(email);
    if (!ALLOWED_DOMAINS.has(domain)) {
      return res.status(403).json({ message: "Email domain is not allowed" });
    }

    // Find user with designation and department details
    const user = await SUser.findOne({
      where: { email },
      attributes: [
        "id",
        "email",
        "password_hash",
        "first_name",
        "last_name",
        "employee_code",
        "department_id",
        "designation_id",
        "contact_no",
        "location",
      ],
      include: [
        {
          model: SDesignation,
          as: "designation",
          attributes: ["name"],
          required: false,
        },
        {
          model: SDepartment,
          as: "department",
          attributes: ["name"],
          required: false,
        },
      ],
    });

    if (!user) {
      return res.status(404).json({
        message: "This email is not registered. Please sign up first.",
        code: "USER_NOT_FOUND"
      });
    }

    if (!user.password_hash) {
      return res.status(400).json({
        message: "Your account exists but no password is set. Please login with Google or reset your password.",
        code: "PASSWORD_NOT_SET"
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch)
      return res.status(400).json({ message: "Invalid credentials" });

    if (!JWT_SECRET) {
      return res.status(500).json({ message: "Server configuration error" });
    }

    // Get designation and department names from the associations
    const designationName = user.designation ? user.designation.name : null;
    const departmentName = user.department ? user.department.name : null;

    // Sign JWT with consistent user object structure
    const userPayload = {
      userId: user.id,
      email: user.email,
      FirstName: user.first_name,
      LastName: user.last_name,
      EmpCode: user.employee_code,
      department_id: user.department_id,
      DepartmentName: departmentName,
      designation_id: user.designation_id,
      DesignationName: designationName,
      ContactNo: user.contact_no,
      Location: user.location,
    };

    const token = signToken({ user: userPayload });

    // Set cookie expiration based on remember me preference
    const cookieMaxAge = remember ? 30 * 24 * 60 * 60 * 1000 : 60 * 60 * 1000; // 30 days or 1 hour

    // Set cookie with appropriate options for environment
    res.cookie("token", token, buildCookieOptions({ maxAge: cookieMaxAge }));

    // Send success response immediately
    res.json({
      success: true,
      user: {
        userId: user.id,
        email: user.email,
        FirstName: user.first_name,
        LastName: user.last_name,
        EmpCode: user.employee_code,
        department_id: user.department_id,
        DepartmentName: departmentName,
        designation_id: user.designation_id,
        DesignationName: designationName,
        ContactNo: user.contact_no,
        Location: user.location,
      },
    });

    // Trigger auto-sync to Google services in the background AFTER response
    setImmediate(() => {
      try {
        const GoogleService = require("../services/googleService");
        GoogleService.syncAllUserTasks(user.id)
          .then((result) => {
            console.log(`Auto-sync status for user ${user.id}:`, result);
          })
          .catch((error) => {
            console.warn(
              `Auto-sync failed for user ${user.id}:`,
              error.message
            );
          });
      } catch (syncError) {
        console.warn("Failed to initiate auto-sync:", syncError.message);
      }
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const logoutUser = (req, res) => {
  res.clearCookie("token", buildCookieOptions());
  res.json({ success: true });
};

const me = (req, res) => {
  // The auth middleware has already verified the token and set req.user
  if (!req.user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  try {
    res.json({ user: req.user });
  } catch (err) {
    res.status(401).json({ message: "Invalid token" });
  }
};

// const logout = async (req, res) => {
//   try {
//     // Clear the HTTP-only cookie
//     res.clearCookie("token", buildCookieOptions());

//     res.json({ message: "Logged out successfully" });
//   } catch (error) {
//     console.error("Error in logout:", error);
//     res.status(500).json({ message: "Internal server error" });
//   }
// };

// Logout user
const logout = async (req, res) => {
  try {
    const cookieOptions = buildCookieOptions()

    res.clearCookie("token", cookieOptions);

    res.cookie("token", "", {
      ...cookieOptions,
      expires: new Date(0),
      maxAge: 0,
    });

    res.status(200).json({ message: "Logged out successfully" });
  } catch (error) {
    console.error("Error in logout:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

const changePassword = async (req, res) => {
  const { userId, oldPassword, newPassword, confirmPassword } = req.body;

  if (!userId || !oldPassword || !newPassword || !confirmPassword) {
    return res.json({ success: false, message: "All fields are required." });
  }
  if (newPassword !== confirmPassword) {
    return res.json({
      success: false,
      message: "New password and confirm password do not match.",
    });
  }

  try {
    const user = await SUser.findByPk(userId);
    if (!user) {
      return res.json({ success: false, message: "User not found." });
    }

    const match = await bcrypt.compare(oldPassword, user.password_hash);
    if (!match) {
      return res.json({
        success: false,
        message: "Old password is incorrect.",
      });
    }

    await SUser.update(
      { password_hash: await bcrypt.hash(newPassword, 10) },
      { where: { id: userId } }
    );
    res.json({ success: true });
  } catch (err) {
    res.json({ success: false, message: "Server error." });
  }
};

const requestPasswordReset = async (req, res) => {
  const { email } = req.body;
  try {
    const user = await SUser.findOne({
      where: { email },
      attributes: ["id", "email"],
    });
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    await SPasswordResetToken.create({
      user_id: user.id,
      token: otp,
      expires_at: new Date(Date.now() + 10 * 60 * 1000),
    });
    await sendOTPEmail(email, otp);

    res.json({ message: "OTP sent to your email" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

const verifyPasswordReset = async (req, res) => {
  let { email, otp, newPassword } = req.body;
  email = email.trim();
  otp = otp.toString().trim();

  try {
    const token = await SPasswordResetToken.findValidToken(email, otp);
    if (!token) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    await SUser.update(
      { password_hash: await bcrypt.hash(newPassword, 10) },
      { where: { id: token.user_id } }
    );
    await SPasswordResetToken.destroy({ where: { id: token.id } });

    res.json({ message: "Password reset successful" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

// Google OAuth methods
const googleAuth = async (req, res) => {
  try {
    const authUrl = getAuthUrl();
    res.redirect(authUrl);
  } catch (err) {
    res.status(500).json({ message: "Error generating auth URL" });
  }
};

const googleCallback = async (req, res) => {
  try {
    const { code } = req.query;
    if (!code) {
      return res
        .status(400)
        .json({ message: "Authorization code is required" });
    }

    // Exchange code for tokens
    const tokens = await getTokensFromCode(code);

    // Validate tokens
    if (!tokens.access_token) {
      throw new Error("No access token received from Google");
    }

    // Get user info from Google
    const { google } = require("googleapis");
    const oauth2 = google.oauth2({ version: "v2" });
    const oauth2Client = new (require("google-auth-library").OAuth2Client)();
    oauth2Client.setCredentials({ access_token: tokens.access_token });

    const userInfo = await oauth2.userinfo.get({ auth: oauth2Client });

    // Enforce domain allowlist before proceeding
    const emailDomain = getEmailDomain(userInfo?.data?.email);
    if (!ALLOWED_DOMAINS.has(emailDomain)) {
      const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
      const errorMessage = encodeURIComponent("Email domain is not allowed");
      return res.redirect(
        `${frontendUrl}/google-callback?error=${errorMessage}`
      );
    }

    // Check if user exists in our database
    let user = await SUser.findOne({
      where: { email: userInfo.data.email },
      attributes: [
        "id",
        "email",
        "first_name",
        "last_name",
        "employee_code",
        "department_id",
        "contact_no",
        "location",
      ],
    });

    if (!user) {
      // Create new user if doesn't exist
      const [firstName, ...lastNameParts] = userInfo.data.name.split(" ");
      const lastName = lastNameParts.join(" ") || "";
      const employee_code = `EMP${String(Date.now()).slice(-7)}`;

      user = await SUser.create({
        employee_code,
        first_name: firstName,
        last_name: lastName,
        email: userInfo.data.email,
        password_hash: await bcrypt.hash("google_oauth_user", 10),
        department_id: null,
        google_id: userInfo.data.id,
      });
    }

    // Update Google tokens in database
    const expiresAt = tokens.expires_in
      ? new Date(Date.now() + tokens.expires_in * 1000)
      : new Date(Date.now() + 3600 * 1000); // Default 1 hour if expires_in not provided

    const updateData = {
      google_id: userInfo.data.id,
      google_access_token: tokens.access_token,
      google_token_expires_at: expiresAt,
    }

    if (tokens.refresh_token) {
      updateData.google_refresh_token = tokens.refresh_token;
    }

    await SUser.update(updateData, { where: { id: user.id } });

    // Generate JWT token
    const token = signToken(
      {
        userId: user.id,
        EmpCode: user.employee_code,
        email: user.email,
        FirstName: user.first_name,
        LastName: user.last_name,
        Location: user.location,
        department_id: user.department_id,
        ContactNo: user.contact_no,
      },
      { expiresIn: "30d" }
    );

    // Set JWT as HTTP-only cookie and redirect
    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "Strict" : "Lax",
      maxAge: 60 * 60 * 1000, // 1 hour
    });

    // Trigger auto-sync to Google services in the background after successful OAuth
    try {
      const GoogleService = require("../services/googleService");
      // Run sync asynchronously without waiting for response
      GoogleService.syncAllUserTasks(user.id)
        .then((result) => {
          if (result.success && result.syncedCount > 0) {
            console.log(
              `Auto-sync completed for user ${user.id} after Google OAuth: ${result.syncedCount} tasks synced`
            );
          }
        })
        .catch((error) => {
          console.warn(
            `Auto-sync failed for user ${user.id} after Google OAuth:`,
            error.message
          );
        });
    } catch (syncError) {
      console.warn(
        "Failed to initiate auto-sync after Google OAuth:",
        syncError.message
      );
    }

    res.redirect(`${frontendUrl}/google-callback?success=true`);
  } catch (err) {
    if (process.env.NODE_ENV !== "production") {
      console.error("Google callback error:", err);
    }
    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
    const errorMessage = encodeURIComponent(
      err.message || "Authentication failed"
    );
    res.redirect(`${frontendUrl}/google-callback?error=${errorMessage}`);
  }
};

const disconnectGoogle = async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    // Clear Google tokens
    await SUser.update(
      {
        google_access_token: null,
        google_refresh_token: null,
        google_token_expires_at: null,
      },
      { where: { id: userId } }
    );
    res.json({ message: "Google account disconnected successfully" });
  } catch (err) {
    res.status(500).json({ message: "Error disconnecting Google account" });
  }
};

const getGoogleConnectionStatus = async (req, res) => {
  try {
    const { userId } = req.params;
    const u = await SUser.findOne({
      where: {
        id: userId,
        google_access_token: { [Op.ne]: null },
        [Op.or]: [
          { google_token_expires_at: null },
          { google_token_expires_at: { [Op.gt]: new Date() } },
        ],
      },
    });
    res.json({ connected: !!u });
  } catch (err) {
    res
      .status(500)
      .json({ message: "Error checking Google connection status" });
  }
};

module.exports = {
  getDepartments,
  getDepartmentById,
  getDesignations,
  getDesignationById,
  registerUser,
  createUser,
  loginUser,
  logoutUser,
  me,
  logout,
  changePassword,
  requestPasswordReset,
  verifyPasswordReset,
  getEmployeeList,
  // Google OAuth methods
  googleAuth,
  googleCallback,
  disconnectGoogle,
  getGoogleConnectionStatus,
};
