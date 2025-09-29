const { DataTypes, Sequelize } = require("sequelize");
const sequelize = require("../config/sequelize");

const User = sequelize.define(
  "User",
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      allowNull: false,
      defaultValue: DataTypes.UUIDV4,
    },
    employee_code: {
      type: DataTypes.STRING(20),
      allowNull: false,
      unique: true,
    },
    first_name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    last_name: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    email: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    department_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "departments", key: "id" },
    },
    designation_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "designations", key: "id" },
    },
    contact_no: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    location: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    dob: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    gender: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    joining_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    skills: {
      type: DataTypes.TEXT, // NVARCHAR(MAX)
      allowNull: true,
    },
    google_id: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    google_access_token: {
      type: DataTypes.TEXT, // NVARCHAR(MAX)
      allowNull: true,
    },
    google_refresh_token: {
      type: DataTypes.TEXT, // NVARCHAR(MAX)
      allowNull: true,
    },
    google_token_expires_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    // Hierarchical management
    l1_manager_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "users", key: "id" },
    },
    l2_manager_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "users", key: "id" },
    },
    created_at: {
      type: DataTypes.DATE, // datetime2
      allowNull: false,
      defaultValue: Sequelize.literal("getutcdate()"),
    },
    updated_at: {
      type: DataTypes.DATE, // datetime2
      allowNull: false,
      defaultValue: Sequelize.literal("getutcdate()"),
    },
  },
  {
    tableName: "users",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
    indexes: [
      { unique: true, fields: ["email"] },
      { unique: true, fields: ["employee_code"] },
    ],
  }
);

// Static methods for Google integration
User.getGoogleTokens = async function (userId) {
  const user = await this.findByPk(userId, {
    attributes: [
      "google_access_token",
      "google_refresh_token",
      "google_token_expires_at",
    ],
  });
  return user
    ? {
        google_access_token: user.google_access_token,
        google_refresh_token: user.google_refresh_token,
        google_token_expires_at: user.google_token_expires_at,
      }
    : null;
};

User.updateGoogleTokens = async function (
  userId,
  accessToken,
  refreshToken,
  expiresAt
) {
  await this.update(
    {
      google_access_token: accessToken,
      google_refresh_token: refreshToken,
      google_token_expires_at: expiresAt,
    },
    { where: { id: userId } }
  );
};

User.hasValidGoogleToken = async function (userId) {
  const user = await this.findByPk(userId, {
    attributes: ["google_access_token", "google_token_expires_at"],
  });

  if (!user || !user.google_access_token) {
    return false;
  }

  // Check if token is expired
  if (
    user.google_token_expires_at &&
    new Date() > new Date(user.google_token_expires_at)
  ) {
    return false;
  }

  return true;
};

module.exports = User;
