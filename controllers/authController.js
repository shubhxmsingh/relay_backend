// Authentication and user account controller
// Handles login/logout, user management, OTP-based reset, and Google OAuth
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { sendOTPEmail } = require("../utils/email");
const { User, Department, PasswordResetToken } = require("../models/userModel");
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

const getEmailDomain = (email) => {
  try {
    return String(email || "")
      .toLowerCase()
      .split("@")[1] || "";
  } catch {
    return "";
  }
};

const getEmployeeList = async (req, res) => {
  try {
    const employeeList = await User.getAllEmp();
    res.json(employeeList);
  } catch (err) {
    res.status(500).json({ message: "Server Error" });
  }
};

const getDepartments = async (req, res) => {
  try {
    const departments = await Department.getAll();
    res.json(departments);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

const getDepartmentById = async (req, res) => {
  try {
    const department = await Department.getById(req.params.id);
    if (!department) return res.status(404).json({ message: "Not found" });
    res.json(department);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

// --- Public self-registration ---
const registerUser = async (req, res) => {
  try {
    const { FirstName, LastName, email, password, department_id } = req.body || {};
    if (!FirstName || !LastName || !email || !password) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    // Enforce domain allowlist
    const domain = getEmailDomain(email);
    if (!ALLOWED_DOMAINS.has(domain)) {
      return res.status(403).json({ message: 'Email domain is not allowed' });
    }

    // Unique email check
    const existing = await User.findByEmail(email);
    if (existing) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    await User.create({ FirstName, LastName, email, password, department_id });
    return res.status(201).json({ message: 'Account created successfully' });
  } catch (err) {
    return res.status(500).json({ message: 'Server error' });
  }
};

const createUser = async (req, res) => {
  const { EmpCode } = req.body;
  try {
    const existingUser = await User.findByEmpCode(EmpCode);
    if (existingUser) {
      return res.status(400).json({ message: "EmpCode already exists" });
    }
    await User.createByAdmin(req.body);
    res.json({ message: "User created successfully" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const loginUser = async (req, res) => {
  const { email, password, remember } = req.body;
  try {
    // Enforce domain allowlist
    const domain = getEmailDomain(email);
    if (!ALLOWED_DOMAINS.has(domain)) {
      return res.status(403).json({ message: "Email domain is not allowed" });
    }

    const user = await User.findByEmail(email);
    if (!user) return res.status(400).json({ message: "Invalid credentials" });

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch)
      return res.status(400).json({ message: "Invalid credentials" });

    if (!JWT_SECRET) {
      return res.status(500).json({ message: "Server configuration error" });
    }

    // Set token expiration based on remember me preference
    const tokenExpiry = remember ? "30d" : "1h"; // 30 days if remember me, 1 hour if not
    
    const token = jwt.sign(
      {
        userId: user.id,
        EmpCode: user.EmpCode,
        email: user.email,
        FirstName: user.FirstName,
        LastName: user.LastName,
        Role: user.Role,
        Location: user.Location,
        department_id: user.department_id,
        ContactNo: user.ContactNo,
      },
      JWT_SECRET,
      { expiresIn: tokenExpiry }
    );
    
    // Set cookie expiration based on remember me preference
    const cookieMaxAge = remember ? 30 * 24 * 60 * 60 * 1000 : 60 * 60 * 1000; // 30 days or 1 hour
    
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "Strict" : "Lax",
      maxAge: cookieMaxAge,
    });

    // Trigger auto-sync to Google services in the background
    try {
      const GoogleService = require('../services/googleService');
      // Run sync asynchronously without waiting for response
      GoogleService.syncAllUserTasks(user.id)
        .then(result => {
          if (result.success && result.syncedCount > 0) {
            console.log(`Auto-sync completed for user ${user.id}: ${result.syncedCount} tasks synced`);
          }
        })
        .catch(error => {
          console.warn(`Auto-sync failed for user ${user.id}:`, error.message);
        });
    } catch (syncError) {
      console.warn('Failed to initiate auto-sync:', syncError.message);
    }

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const logoutUser = (req, res) => {
  res.clearCookie("token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "Strict" : "Lax",
  });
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
    const user = await User.findById(userId);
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

    await User.updatePassword(userId, newPassword);
    res.json({ success: true });
  } catch (err) {
    res.json({ success: false, message: "Server error." });
  }
};

const requestPasswordReset = async (req, res) => {
  const { email } = req.body;
  try {
    const user = await User.findByEmail(email);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    await PasswordResetToken.create(user.id, email, otp);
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
    const token = await PasswordResetToken.findValidToken(email, otp);
    if (!token) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    await User.updatePassword(token.user_id, newPassword);
    await PasswordResetToken.markAsUsed(token.id);

    res.json({ message: "Password reset successful" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

// Google OAuth methods
const googleAuth = async (req, res) => {
  try {
    const authUrl = getAuthUrl();
    res.json({ authUrl });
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
      return res.redirect(`${frontendUrl}/google-callback?error=${errorMessage}`);
    }

    // Check if user exists in our database
    let user = await User.findByEmail(userInfo.data.email);

    if (!user) {
      // Create new user if doesn't exist
      const [firstName, ...lastNameParts] = userInfo.data.name.split(" ");
      const lastName = lastNameParts.join(" ") || "";

      await User.create({
        FirstName: firstName,
        LastName: lastName,
        email: userInfo.data.email,
        password: "google_oauth_user", // Placeholder password
        department_id: null,
      });

      user = await User.findByEmail(userInfo.data.email);
    }

    // Update Google tokens in database
    const expiresAt = tokens.expires_in
      ? new Date(Date.now() + tokens.expires_in * 1000)
      : new Date(Date.now() + 3600 * 1000); // Default 1 hour if expires_in not provided

    await User.updateGoogleTokens(
      user.id,
      tokens.access_token,
      tokens.refresh_token,
      expiresAt
    );

    // Generate JWT token
    const token = jwt.sign(
      {
        userId: user.id,
        EmpCode: user.EmpCode,
        email: user.email,
        FirstName: user.FirstName,
        LastName: user.LastName,
        Role: user.Role,
        Location: user.Location,
        department_id: user.department_id,
        ContactNo: user.ContactNo,
      },
      JWT_SECRET,
      { expiresIn: "1h" }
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
      const GoogleService = require('../services/googleService');
      // Run sync asynchronously without waiting for response
      GoogleService.syncAllUserTasks(user.id)
        .then(result => {
          if (result.success && result.syncedCount > 0) {
            console.log(`Auto-sync completed for user ${user.id} after Google OAuth: ${result.syncedCount} tasks synced`);
          }
        })
        .catch(error => {
          console.warn(`Auto-sync failed for user ${user.id} after Google OAuth:`, error.message);
        });
    } catch (syncError) {
      console.warn('Failed to initiate auto-sync after Google OAuth:', syncError.message);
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
    await User.updateGoogleTokens(userId, null, null, null);
    res.json({ message: "Google account disconnected successfully" });
  } catch (err) {
    res.status(500).json({ message: "Error disconnecting Google account" });
  }
};

const getGoogleConnectionStatus = async (req, res) => {
  try {
    const { userId } = req.params;
    const hasValidToken = await User.hasValidGoogleToken(userId);
    res.json({ connected: !!hasValidToken });
  } catch (err) {
    res
      .status(500)
      .json({ message: "Error checking Google connection status" });
  }
};

module.exports = {
  getDepartments,
  getDepartmentById,
  registerUser,
  createUser,
  loginUser,
  logoutUser,
  me,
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
