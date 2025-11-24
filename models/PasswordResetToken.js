const { DataTypes, Sequelize } = require('sequelize');
const sequelize = require("../config/sequelize")

const PasswordResetToken = sequelize.define('PasswordResetToken', {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      allowNull: false,
      defaultValue: DataTypes.UUIDV4
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
    },
    token: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  }, {
    tableName: 'password_reset_tokens',
    timestamps: false,
    underscored: true,
  });

// Static method to find valid token
PasswordResetToken.findValidToken = async function(email, otp) {
  const { User } = require('./index');
  const { Op } = require('sequelize');
  
  const user = await User.findOne({ where: { email } });
  if (!user) return null;
  
  const token = await this.findOne({
    where: {
      user_id: user.id,
      token: otp,
      expires_at: { [Op.gt]: new Date() }
    }
  });
  
  return token;
};

module.exports = PasswordResetToken;



